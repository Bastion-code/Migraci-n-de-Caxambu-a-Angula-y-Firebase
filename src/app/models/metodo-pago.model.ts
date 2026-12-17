export type TipoMetodoPago =
  | 'mercadopago'
  | 'tarjeta_credito'
  | 'tarjeta_debito'
  | 'transferencia'
  | 'efectivo';

export interface PlanCuota {
  cuotas: number;
  recargoPorcentaje: number; // 0 = sin interés
}

export interface MetodoPagoConfig {
  id: TipoMetodoPago;
  nombre: string;
  descripcion: string;
  icono: string;
  color: string;
  activo: boolean;
  descuentoPorcentaje: number;
  recargoPorcentaje: number;
  orden: number;
  alias?: string;
  cvu?: string;
  titular?: string;
  banco?: string;
  cuotasDisponibles?: PlanCuota[];
  instrucciones?: string;
}

export interface ResumenCalculoPago {
  subtotal: number;
  descuentoPorcentaje: number;
  descuentoMonto: number;
  recargoPorcentaje: number;
  recargoMonto: number;
  totalFinal: number;
  cuotas: number;
  montoCuota: number;
}

export interface DetallePagoPedido extends ResumenCalculoPago {
  metodoId: TipoMetodoPago;
  metodoNombre: string;
  marcaTarjeta?: string;
  ultimos4Digitos?: string;
  titularTarjeta?: string;
  comprobanteRef?: string;
  abonaCon?: number;
  vuelto?: number;
}

export const METODOS_PAGO_DEFAULT: MetodoPagoConfig[] = [
  {
    id: 'mercadopago',
    nombre: 'Mercado Pago / QR',
    descripcion: 'Escaneá el QR o transferí a nuestra cuenta MP / MODO',
    icono: 'fa-qrcode',
    color: '#009ee3',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 0,
    orden: 1,
    alias: 'CAXAMBU.CAFE.MP',
    cvu: '0000003100043829104829',
    titular: 'Mariano Ariel Armesto',
    banco: 'Mercado Pago',
    instrucciones: 'Escaneá el código QR desde Mercado Pago o MODO, o enviá el total al alias indicado.'
  },
  {
    id: 'tarjeta_credito',
    nombre: 'Tarjeta de Crédito',
    descripcion: 'Visa, Mastercard, Amex — Hasta 12 cuotas',
    icono: 'fa-credit-card',
    color: '#e67e22',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 0,
    orden: 2,
    cuotasDisponibles: [
      { cuotas: 1, recargoPorcentaje: 0 },
      { cuotas: 3, recargoPorcentaje: 0 },
      { cuotas: 6, recargoPorcentaje: 12 },
      { cuotas: 12, recargoPorcentaje: 25 }
    ],
    instrucciones: 'Elegí el plan de cuotas que mejor se adapte a tu compra.'
  },
  {
    id: 'tarjeta_debito',
    nombre: 'Tarjeta de Débito',
    descripcion: 'Pago inmediato en 1 cuota sin recargo',
    icono: 'fa-money-check-dollar',
    color: '#2980b9',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 0,
    orden: 3,
    instrucciones: 'Acreditación instantánea con cualquier tarjeta de débito bancaria.'
  },
  {
    id: 'transferencia',
    nombre: 'Transferencia Bancaria',
    descripcion: 'CBU / CVU o Alias con acreditación directa',
    icono: 'fa-building-columns',
    color: '#6c5ce7',
    activo: true,
    descuentoPorcentaje: 10,
    recargoPorcentaje: 0,
    orden: 4,
    alias: 'CAXAMBU.CAFE.MP',
    cvu: '0000003100043829104829',
    titular: 'Mariano Ariel Armesto',
    banco: 'Mercado Pago / Banco Nación',
    instrucciones: 'Realizá la transferencia y podés ingresar el N° de operación o enviarlo por WhatsApp.'
  },
  {
    id: 'efectivo',
    nombre: 'Efectivo',
    descripcion: 'Abonás al recibir tu pedido o retirar en sucursal',
    icono: 'fa-money-bill-wave',
    color: '#27ae60',
    activo: true,
    descuentoPorcentaje: 10,
    recargoPorcentaje: 0,
    orden: 5,
    instrucciones: 'Pago contra entrega o retiro en tienda. Indicá con cuánto abonás si necesitás vuelto.'
  }
];
