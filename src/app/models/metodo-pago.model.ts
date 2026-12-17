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
    alias: 'CAXAMBU',
    cvu: '0000177500090216824833',
    titular: 'Sebastian Vidal Salvarredi',
    banco: 'Conexion de Altura SA',
    instrucciones: 'Escaneá el QR de referencia o enviá el total al alias indicado. El pago queda sujeto a verificación.'
  },
  {
    id: 'tarjeta_credito',
    nombre: 'Tarjeta de Crédito',
    descripcion: 'Visa, Mastercard — Hasta 12 cuotas (simulado)',
    icono: 'fa-credit-card',
    color: '#e67e22',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 0,
    orden: 2,
    cuotasDisponibles: [
      { cuotas: 1, recargoPorcentaje: 6 },
      { cuotas: 3, recargoPorcentaje: 9 },
      { cuotas: 6, recargoPorcentaje: 12 },
      { cuotas: 12, recargoPorcentaje: 25 }
    ],
    instrucciones: 'Simulación de pago en cuotas con tarjeta de crédito. No se realizan cobros reales ni se almacena la tarjeta.'
  },
  {
    id: 'tarjeta_debito',
    nombre: 'Tarjeta de Débito',
    descripcion: 'Pago en 1 cuota con tarjeta de débito (simulado)',
    icono: 'fa-money-check-dollar',
    color: '#2980b9',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 5,
    orden: 3,
    instrucciones: 'Simulación de pago en 1 cuota con tarjeta de débito. No se realizan cobros reales ni se almacena la tarjeta.'
  },
  {
    id: 'transferencia',
    nombre: 'Transferencia Bancaria',
    descripcion: 'CBU / CVU o Alias con acreditación directa',
    icono: 'fa-building-columns',
    color: '#6c5ce7',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 3,
    orden: 4,
    alias: 'CAXAMBU',
    cvu: '0000177500090216824833',
    titular: 'Sebastian Vidal Salvarredi',
    banco: 'Conexion de Altura SA',
    instrucciones: 'Realizá la transferencia y podés ingresar el N° de operación o enviarlo por WhatsApp.'
  },
  {
    id: 'efectivo',
    nombre: 'Efectivo',
    descripcion: 'Abonás al recibir tu pedido o retirar en sucursal',
    icono: 'fa-money-bill-wave',
    color: '#27ae60',
    activo: true,
    descuentoPorcentaje: 0,
    recargoPorcentaje: 0,
    orden: 5,
    instrucciones: 'Pago contra entrega o retiro en tienda. Indicá con cuánto abonás si necesitás vuelto.'
  }
];
