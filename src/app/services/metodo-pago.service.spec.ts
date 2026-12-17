import { TestBed } from '@angular/core/testing';
import { MetodoPagoService } from './metodo-pago.service';
import { METODOS_PAGO_DEFAULT } from '../models/metodo-pago.model';

describe('MetodoPagoService', () => {
  let service: MetodoPagoService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MetodoPagoService);
  });

  it('debería aplicar descuento correctamente en efectivo', () => {
    const efectivo = METODOS_PAGO_DEFAULT.find(m => m.id === 'efectivo')!;
    const resumen = service.calcularResumenPago(10000, efectivo, 1);

    expect(resumen.descuentoPorcentaje).toBe(10);
    expect(resumen.descuentoMonto).toBe(1000);
    expect(resumen.totalFinal).toBe(9000);
    expect(resumen.cuotas).toBe(1);
  });

  it('debería calcular cuotas sin interés y con recargo en tarjeta de crédito', () => {
    const credito = METODOS_PAGO_DEFAULT.find(m => m.id === 'tarjeta_credito')!;

    const tresCuotas = service.calcularResumenPago(12000, credito, 3);
    expect(tresCuotas.recargoPorcentaje).toBe(0);
    expect(tresCuotas.totalFinal).toBe(12000);
    expect(tresCuotas.montoCuota).toBe(4000);

    const seisCuotas = service.calcularResumenPago(10000, credito, 6);
    expect(seisCuotas.recargoPorcentaje).toBe(12);
    expect(seisCuotas.recargoMonto).toBe(1200);
    expect(seisCuotas.totalFinal).toBe(11200);
    expect(seisCuotas.montoCuota).toBe(Math.round(11200 / 6));
  });

  it('debería detectar marcas de tarjeta correctamente', () => {
    expect(service.detectarMarcaTarjeta('4532 1234 5678 9012')).toBe('Visa');
    expect(service.detectarMarcaTarjeta('5412 1234 5678 9012')).toBe('Mastercard');
    expect(service.detectarMarcaTarjeta('3782 822463 10005')).toBe('American Express');
  });
});
