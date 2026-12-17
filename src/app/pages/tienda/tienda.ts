import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductoService } from '../../services/producto.service';
import { Producto, Resena } from '../../models/producto.model';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import {
  DetallePagoPedido,
  MetodoPagoConfig,
  PlanCuota,
  ResumenCalculoPago,
  TipoMetodoPago
} from '../../models/metodo-pago.model';
import { Auth, onAuthStateChanged, User } from 'firebase/auth';
import { FIREBASE_AUTH, FIRESTORE } from '../../app.config';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { ToastService } from '../../services/toast.service';
import jsPDF from 'jspdf';

@Component({
  selector: 'app-tienda',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tienda.html',
  styleUrl: './tienda.css'
})
export class Tienda implements OnInit {
  private productoService = inject(ProductoService);
  private metodoPagoService = inject(MetodoPagoService);
  private auth: Auth = inject(FIREBASE_AUTH);
  private firestore = inject(FIRESTORE);
  private toast = inject(ToastService);

  productos = signal<Producto[]>([]);
  carrito = signal<{ producto: Producto; cantidad: number }[]>([]);
  usuarioActual = signal<User | null>(null);

  historialPedidos = signal<any[]>([]);
  historialAbierto = signal(false);

  // ==========================================
  // MÉTODOS DE PAGO DINÁMICOS (FIRESTORE)
  // ==========================================
  metodosPagoActivos = signal<MetodoPagoConfig[]>([]);
  metodoSeleccionadoId = signal<TipoMetodoPago>('mercadopago');
  cuotasSeleccionadas = signal<number>(1);

  mostrarPago = signal(false);
  procesandoPago = signal(false);
  errorPago = signal('');

  // Campos del formulario de checkout
  numeroTarjeta = '';
  titularTarjeta = '';
  vencimiento = '';
  cvv = '';
  comprobanteRef = '';
  pagoJusto = true;
  abonaCon: number | null = null;

  // Modal de confirmación exitosa con botón a WhatsApp
  pedidoExitoso = signal<any | null>(null);
  urlWhatsAppPedido = signal<string>('');

  // ==========================================
  // CÁLCULOS EN TIEMPO REAL DEL CHECKOUT
  // ==========================================
  subtotalCarrito = computed(() => {
    return this.carrito().reduce((acc, item) => acc + (item.producto.precio * item.cantidad), 0);
  });

  metodoSeleccionado = computed<MetodoPagoConfig | null>(() => {
    const activos = this.metodosPagoActivos();
    if (activos.length === 0) return null;
    return activos.find(m => m.id === this.metodoSeleccionadoId()) || activos[0];
  });

  resumenPago = computed<ResumenCalculoPago>(() => {
    return this.metodoPagoService.calcularResumenPago(
      this.subtotalCarrito(),
      this.metodoSeleccionado(),
      this.cuotasSeleccionadas()
    );
  });

  mejorDescuentoActivo = computed(() => {
    const conDesc = this.metodosPagoActivos().filter(m => m.descuentoPorcentaje > 0);
    if (conDesc.length === 0) return null;
    const maxPct = Math.max(...conDesc.map(m => m.descuentoPorcentaje));
    const nombres = conDesc
      .filter(m => m.descuentoPorcentaje === maxPct)
      .map(m => m.nombre.split(' ')[0]);
    return { porcentaje: maxPct, nombres: nombres.join(' / ') };
  });

  // ==========================================
  // ESTADOS DEL SISTEMA DE RESEÑAS
  // ==========================================
  resenasActuales = signal<Resena[]>([]);
  productoSeleccionadoId = signal<string | null>(null);
  nuevoComentario = signal<string>('');
  nuevaCalificacion = signal<number>(5);

  ngOnInit() {
    this.productoService.getProductos().subscribe(data => {
      this.productos.set(data);
    });

    this.metodoPagoService.getMetodosPago().subscribe(metodos => {
      const activos = metodos.filter(m => m.activo).sort((a, b) => a.orden - b.orden);
      this.metodosPagoActivos.set(activos);

      // Si el método seleccionado fue desactivado por el admin, elegir el primero disponible
      if (activos.length > 0 && !activos.some(m => m.id === this.metodoSeleccionadoId())) {
        this.seleccionarMetodo(activos[0]);
      }
    });

    onAuthStateChanged(this.auth, (user) => {
      this.usuarioActual.set(user);
      if (user && user.email) {
        this.escucharPedidosEnTiempoReal(user.email);
      } else {
        this.historialPedidos.set([]);
      }
    });
  }

  escucharPedidosEnTiempoReal(email: string) {
    const pedidosRef = collection(this.firestore, 'pedidos');
    const q = query(pedidosRef, where('clienteEmail', '==', email));

    onSnapshot(q, (snapshot) => {
      const pedidos = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      const ordenados = pedidos.sort((a: any, b: any) => {
        const timeA = a.timestamp?.seconds || 0;
        const timeB = b.timestamp?.seconds || 0;
        return timeB - timeA;
      });

      this.historialPedidos.set(ordenados);
    }, (error) => {
      console.error('Error al escuchar pedidos en tiempo real:', error);
    });
  }

  toggleHistorial() {
    this.historialAbierto.update(val => !val);
  }

  agregarAlCarrito(producto: Producto) {
    if (producto.stock <= 0) {
      this.toast.error(`"${producto.nombre}" se encuentra temporalmente agotado.`);
      return;
    }

    const itemExistente = this.carrito().find(item => item.producto.id === producto.id);
    const cantidadActual = itemExistente ? itemExistente.cantidad : 0;

    if (cantidadActual + 1 > producto.stock) {
      this.toast.warning(`Solo quedan ${producto.stock} unidades en stock de "${producto.nombre}".`);
      return;
    }

    this.carrito.update(cart => {
      const index = cart.findIndex(item => item.producto.id === producto.id);
      if (index >= 0) {
        cart[index].cantidad++;
        return [...cart];
      }
      return [...cart, { producto, cantidad: 1 }];
    });

    this.toast.success(`"${producto.nombre}" agregado al carrito.`);
  }

  quitarDelCarrito(productoId: string | undefined) {
    this.carrito.update(cart => cart.filter(item => item.producto.id !== productoId));
    this.toast.info('Producto quitado del carrito.');
  }

  // ==========================================
  // CHECKOUT Y MÉTODOS DE PAGO
  // ==========================================
  abrirPago() {
    const user = this.usuarioActual();
    if (!user) {
      this.toast.warning('Debés iniciar sesión para realizar un pedido.');
      return;
    }
    if (this.carrito().length === 0) {
      this.toast.warning('Tu carrito está vacío.');
      return;
    }
    if (this.metodosPagoActivos().length === 0) {
      this.toast.error('No hay métodos de pago habilitados en este momento.');
      return;
    }

    const actual = this.metodoSeleccionado();
    if (actual) {
      this.seleccionarMetodo(actual);
    }

    this.errorPago.set('');
    this.mostrarPago.set(true);
  }

  cerrarPago() {
    if (this.procesandoPago()) return;
    this.mostrarPago.set(false);
    this.limpiarFormularioPago();
    this.errorPago.set('');
  }

  limpiarFormularioPago() {
    this.numeroTarjeta = '';
    this.titularTarjeta = '';
    this.vencimiento = '';
    this.cvv = '';
    this.comprobanteRef = '';
    this.pagoJusto = true;
    this.abonaCon = null;
  }

  seleccionarMetodo(metodo: MetodoPagoConfig) {
    this.metodoSeleccionadoId.set(metodo.id);
    this.errorPago.set('');
    if (metodo.id === 'tarjeta_credito' && metodo.cuotasDisponibles?.length) {
      this.cuotasSeleccionadas.set(metodo.cuotasDisponibles[0].cuotas);
    } else {
      this.cuotasSeleccionadas.set(1);
    }
  }

  seleccionarPlanCuota(plan: PlanCuota) {
    this.cuotasSeleccionadas.set(plan.cuotas);
    this.errorPago.set('');
  }

  calcularResumenParaPlan(metodo: MetodoPagoConfig, plan: PlanCuota): ResumenCalculoPago {
    return this.metodoPagoService.calcularResumenPago(this.subtotalCarrito(), metodo, plan.cuotas);
  }

  tieneCuotasSinInteres(metodo: MetodoPagoConfig): number {
    if (metodo.id !== 'tarjeta_credito' || !metodo.cuotasDisponibles?.length) return 0;
    const sinInt = metodo.cuotasDisponibles.filter(c => c.recargoPorcentaje === 0 && c.cuotas > 1);
    if (sinInt.length === 0) return 0;
    return Math.max(...sinInt.map(c => c.cuotas));
  }

  onNumeroTarjetaInput(valor: string) {
    const digitos = valor.replace(/\D/g, '').slice(0, 16);
    this.numeroTarjeta = digitos.replace(/(.{4})/g, '$1 ').trim();
  }

  onVencimientoInput(valor: string) {
    const digitos = valor.replace(/\D/g, '').slice(0, 4);
    if (digitos.length >= 3) {
      this.vencimiento = `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
    } else {
      this.vencimiento = digitos;
    }
  }

  onCvvInput(valor: string) {
    const maxLen = this.marcaTarjetaDetectada === 'American Express' ? 4 : 3;
    this.cvv = valor.replace(/\D/g, '').slice(0, maxLen);
  }

  get marcaTarjetaDetectada(): string {
    return this.metodoPagoService.detectarMarcaTarjeta(this.numeroTarjeta);
  }

  get numeroTarjetaVisual(): string {
    const limpio = this.numeroTarjeta.replace(/\D/g, '');
    if (!limpio) return '•••• •••• •••• ••••';
    const padded = limpio.padEnd(16, '•');
    return padded.replace(/(.{4})/g, '$1 ').trim();
  }

  get vueltoCalculado(): number {
    const total = this.resumenPago().totalFinal;
    if (!this.abonaCon || this.abonaCon < total) return 0;
    return Math.round(this.abonaCon - total);
  }

  async copiarAlPortapapeles(texto: string | undefined, etiqueta: string) {
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      this.toast.success(`${etiqueta} copiado: ${texto}`);
    } catch {
      const temp = document.createElement('textarea');
      temp.value = texto;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      this.toast.success(`${etiqueta} copiado: ${texto}`);
    }
  }

  cerrarModalExito() {
    this.pedidoExitoso.set(null);
  }

  async confirmarPago() {
    if (this.procesandoPago()) return;
    this.errorPago.set('');
    const metodo = this.metodoSeleccionado();
    if (!metodo) {
      this.errorPago.set('Seleccioná un método de pago válido.');
      return;
    }

    const resumen = this.resumenPago();
    const esTarjeta = metodo.id === 'tarjeta_credito' || metodo.id === 'tarjeta_debito';

    let ultimos4Digitos: string | undefined;
    let marcaTarjeta: string | undefined;

    if (esTarjeta) {
      const numeroLimpio = this.numeroTarjeta.replace(/\D/g, '');
      const marca = this.marcaTarjetaDetectada;
      const esAmex = marca === 'American Express';
      const longitudEsperada = esAmex ? 15 : 16;

      if (numeroLimpio.length !== longitudEsperada) {
        this.errorPago.set(`El número de tarjeta debe tener ${longitudEsperada} dígitos.`);
        return;
      }

      if (this.titularTarjeta.trim().length < 3) {
        this.errorPago.set('Ingresá el nombre y apellido del titular de la tarjeta.');
        return;
      }

      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(this.vencimiento)) {
        this.errorPago.set('El vencimiento debe tener formato MM/AA.');
        return;
      } else {
        const [mes, anio] = this.vencimiento.split('/').map(Number);
        const fechaVenc = new Date(2000 + anio, mes, 0, 23, 59, 59);
        if (fechaVenc < new Date()) {
          this.errorPago.set('La tarjeta está vencida.');
          return;
        }
      }

      const cvvRegex = esAmex ? /^\d{4}$/ : /^\d{3}$/;
      if (!cvvRegex.test(this.cvv)) {
        this.errorPago.set(`El código de seguridad (CVV) debe tener ${esAmex ? 4 : 3} dígitos.`);
        return;
      }

      ultimos4Digitos = numeroLimpio.slice(-4);
      marcaTarjeta = marca;
    }

    if (metodo.id === 'efectivo' && !this.pagoJusto) {
      if (!this.abonaCon || Number(this.abonaCon) < resumen.totalFinal) {
        this.errorPago.set(`El monto con el que abonás debe ser igual o mayor a $${resumen.totalFinal}.`);
        return;
      }
    }

    const detallePago: DetallePagoPedido = {
      ...resumen,
      metodoId: metodo.id,
      metodoNombre: metodo.nombre,
      ...(esTarjeta
        ? {
            marcaTarjeta,
            ultimos4Digitos,
            titularTarjeta: this.titularTarjeta.trim().toUpperCase()
          }
        : {}),
      ...(metodo.id === 'transferencia' || metodo.id === 'mercadopago'
        ? this.comprobanteRef.trim()
          ? { comprobanteRef: this.comprobanteRef.trim() }
          : {}
        : {}),
      ...(metodo.id === 'efectivo' && !this.pagoJusto && this.abonaCon
        ? {
            abonaCon: Number(this.abonaCon),
            vuelto: this.vueltoCalculado
          }
        : {})
    };

    this.procesandoPago.set(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const exito = await this.finalizarCompra(detallePago);
      if (exito) {
        this.mostrarPago.set(false);
      }
    } finally {
      this.procesandoPago.set(false);
    }
  }

  async finalizarCompra(detallePago: DetallePagoPedido): Promise<boolean> {
    const user = this.usuarioActual();
    if (!user || !user.email) return false;

    try {
      const itemsComprados = [...this.carrito()];

      const { numeroCompra, fechaHora, total } = await this.productoService.finalizarCompra(
        user.email,
        itemsComprados,
        detallePago.metodoNombre,
        detallePago
      );

      const pedidoParaPDF = {
        items: itemsComprados,
        clienteEmail: user.email,
        subtotal: detallePago.subtotal,
        total,
        numeroCompra,
        fechaHora,
        metodoPago: detallePago.metodoNombre,
        detallePago
      };

      // Generar y descargar comprobante PDF
      this.generarComprobantePDF(pedidoParaPDF);

      // Armar mensaje directo para enviar por WhatsApp a Mariano
      const detalleItems = itemsComprados
        .map(i => `  • ${i.producto.nombre} (x${i.cantidad}) - $${i.producto.precio * i.cantidad}`)
        .join('\n');

      const extrasPago: string[] = [];
      if (detallePago.descuentoMonto > 0) {
        extrasPago.push(`🏷️ *Descuento (${detallePago.descuentoPorcentaje}%):* -$${detallePago.descuentoMonto}`);
      }
      if (detallePago.recargoMonto > 0) {
        extrasPago.push(`📈 *Recargo (${detallePago.recargoPorcentaje}%):* +$${detallePago.recargoMonto}`);
      }
      if (detallePago.cuotas > 1) {
        extrasPago.push(`📅 *Plan:* ${detallePago.cuotas} cuotas de $${detallePago.montoCuota}`);
      }
      if (detallePago.ultimos4Digitos) {
        extrasPago.push(`💳 *Tarjeta:* ${detallePago.marcaTarjeta || 'Tarjeta'} terminada en ${detallePago.ultimos4Digitos}`);
      }
      if (detallePago.comprobanteRef) {
        extrasPago.push(`🔢 *N° Comprobante:* ${detallePago.comprobanteRef}`);
      }
      if (detallePago.abonaCon) {
        extrasPago.push(`💵 *Abona con:* $${detallePago.abonaCon} (Vuelto: $${detallePago.vuelto || 0})`);
      }

      const bloqueExtras = extrasPago.length > 0 ? `\n${extrasPago.join('\n')}` : '';

      const mensajeWhatsApp =
        `☕ *¡Hola Mariano! Nuevo pedido en Café Caxambú*\n\n` +
        `🧾 *Orden:* ${numeroCompra}\n` +
        `👤 *Cliente:* ${user.email}\n` +
        `💳 *Forma de Pago:* ${detallePago.metodoNombre}${bloqueExtras}\n` +
        `📅 *Fecha:* ${fechaHora}\n\n` +
        `📦 *Detalle de compra:*\n${detalleItems}\n\n` +
        `💰 *Subtotal:* $${detallePago.subtotal}\n` +
        `✅ *Total Final:* $${total}\n\n` +
        `¡Quedo a la espera de confirmación y entrega!`;

      this.urlWhatsAppPedido.set(`https://wa.me/5492634362734?text=${encodeURIComponent(mensajeWhatsApp)}`);
      this.pedidoExitoso.set(pedidoParaPDF);

      this.toast.success('¡Pedido realizado con éxito! Comprobante PDF descargado.', '¡Operación Exitosa!');

      // Limpiar carrito y campos
      this.carrito.set([]);
      this.limpiarFormularioPago();
      return true;
    } catch (error: any) {
      console.error('Error al enviar el pedido:', error);
      this.toast.error(`Error al procesar el pedido: ${error.message || error}`);
      return false;
    }
  }

  generarComprobantePDF(pedido: any) {
    const pdfDoc = new jsPDF();
    const det: DetallePagoPedido | undefined = pedido.detallePago;

    pdfDoc.setFontSize(20);
    pdfDoc.text('Café Caxambú', 20, 20);
    pdfDoc.setFontSize(12);
    pdfDoc.text('Comprobante de Compra y Remito Oficial', 20, 28);
    pdfDoc.line(20, 32, 190, 32);

    let yPos = 42;
    pdfDoc.text(`Orden: ${pedido.numeroCompra}`, 20, yPos);
    yPos += 8;
    pdfDoc.text(`Cliente: ${pedido.clienteEmail}`, 20, yPos);
    yPos += 8;
    pdfDoc.text(`Fecha y Hora: ${pedido.fechaHora}`, 20, yPos);
    yPos += 8;
    pdfDoc.text(`Método de Pago: ${pedido.metodoPago || 'Mercado Pago'}`, 20, yPos);

    if (det?.cuotas && det.cuotas > 1) {
      yPos += 7;
      pdfDoc.text(`Financiación: ${det.cuotas} cuotas de $${det.montoCuota}`, 20, yPos);
    }
    if (det?.ultimos4Digitos) {
      yPos += 7;
      pdfDoc.text(`Tarjeta: ${det.marcaTarjeta || 'Tarjeta'} **** ${det.ultimos4Digitos}`, 20, yPos);
    }
    if (det?.comprobanteRef) {
      yPos += 7;
      pdfDoc.text(`N° de Referencia / Comprobante: ${det.comprobanteRef}`, 20, yPos);
    }
    if (det?.abonaCon) {
      yPos += 7;
      pdfDoc.text(`Efectivo: Abona con $${det.abonaCon} (Vuelto: $${det.vuelto || 0})`, 20, yPos);
    }

    yPos += 6;
    pdfDoc.line(20, yPos, 190, yPos);

    yPos += 10;
    pdfDoc.setFont('helvetica', 'bold');
    pdfDoc.text('Producto', 20, yPos);
    pdfDoc.text('Cant.', 120, yPos);
    pdfDoc.text('Precio', 145, yPos);
    pdfDoc.text('Subtotal', 170, yPos);
    pdfDoc.setFont('helvetica', 'normal');

    yPos += 8;
    pedido.items.forEach((item: any) => {
      pdfDoc.text(item.producto.nombre, 20, yPos);
      pdfDoc.text(`${item.cantidad}`, 125, yPos);
      pdfDoc.text(`$${item.producto.precio}`, 145, yPos);
      pdfDoc.text(`$${item.producto.precio * item.cantidad}`, 170, yPos);
      yPos += 8;
    });

    pdfDoc.line(20, yPos + 4, 190, yPos + 4);
    yPos += 12;

    if (det && (det.descuentoMonto > 0 || det.recargoMonto > 0)) {
      pdfDoc.setFontSize(11);
      pdfDoc.text(`Subtotal: $${det.subtotal}`, 135, yPos);
      yPos += 7;
      if (det.descuentoMonto > 0) {
        pdfDoc.text(`Descuento (${det.descuentoPorcentaje}%): -$${det.descuentoMonto}`, 135, yPos);
        yPos += 7;
      }
      if (det.recargoMonto > 0) {
        pdfDoc.text(`Recargo (${det.recargoPorcentaje}%): +$${det.recargoMonto}`, 135, yPos);
        yPos += 7;
      }
    }

    pdfDoc.setFont('helvetica', 'bold');
    pdfDoc.setFontSize(14);
    pdfDoc.text(`Total Final: $${pedido.total}`, 135, yPos + 2);

    pdfDoc.setFontSize(10);
    pdfDoc.setFont('helvetica', 'italic');
    pdfDoc.text('Gracias por elegir Café Caxambú. Mendoza, Argentina.', 20, yPos + 20);

    pdfDoc.save(`Comprobante_${pedido.numeroCompra}.pdf`);
  }

  obtenerImagenProducto(nombre: string): string {
    const nombreLower = nombre.toLowerCase();

    if (nombreLower.includes('caxambu brasilero')) {
      return 'assets/img/cafe-2.png';
    } else if (nombreLower.includes('caxambu colombiano')) {
      return 'assets/img/cafe-1.png';
    } else if (nombreLower.includes('flor de brasil tostado')) {
      return 'assets/img/Cafe-Blend.png';
    } else if (nombreLower.includes('flor de brasil 85/15')) {
      return 'assets/img/Cafe-Blend.png';
    } else if (nombreLower.includes('azúcar') || nombreLower.includes('azucar')) {
      return 'assets/img/Caja-Azucar.png';
    } else if (nombreLower.includes('edulco')) {
      return 'assets/img/Caja-Edulco.png';
    } else if (nombreLower.includes('leche en polvo')) {
      return 'assets/img/250g-colombiano-brasil.png';
    } else if (nombreLower.includes('chocolate en polvo')) {
      return 'assets/img/250g-colombiano-brasil.png';
    } else if (nombreLower.includes('cafe con leche') || nombreLower.includes('café con leche')) {
      return 'assets/img/cafe-1.png';
    }

    return 'assets/img/250g-colombiano-brasil.png';
  }

  // ==========================================
  // FUNCIONES PARA SISTEMA DE RESEÑAS
  // ==========================================
  verResenas(productoId: string) {
    this.productoSeleccionadoId.set(productoId);
    this.productoService.getResenasPorProducto(productoId).subscribe(resenas => {
      this.resenasActuales.set(resenas);
    });
  }

  async enviarResena() {
    const user = this.usuarioActual();
    const prodId = this.productoSeleccionadoId();

    if (!user) {
      this.toast.warning('Debés iniciar sesión para dejar una reseña.');
      return;
    }

    if (!prodId || this.nuevoComentario().trim() === '') {
      this.toast.warning('Por favor escribí un comentario antes de publicar.');
      return;
    }

    try {
      await this.productoService.crearResena({
        productoId: prodId,
        usuarioEmail: user.email || 'Anónimo',
        comentario: this.nuevoComentario(),
        calificacion: this.nuevaCalificacion()
      });

      this.toast.success('¡Reseña publicada con éxito! Gracias por tu opinión.');
      this.nuevoComentario.set('');
      this.nuevaCalificacion.set(5);
    } catch (error) {
      console.error('Error al publicar reseña:', error);
      this.toast.error('Hubo un error al procesar tu reseña.');
    }
  }
}
