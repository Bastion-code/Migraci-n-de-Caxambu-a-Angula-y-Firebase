import { TestBed } from '@angular/core/testing';
import { MetodoPagoService } from './metodo-pago.service';
import { METODOS_PAGO_DEFAULT } from '../models/metodo-pago.model';

describe('MetodoPagoService', () => {
  let service: MetodoPagoService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MetodoPagoService);
  });

  it('debería calcular precio lista en efectivo por defecto y aplicar descuentos personalizados', () => {
    const efectivo = METODOS_PAGO_DEFAULT.find(m => m.id === 'efectivo')!;
    const resumenLista = service.calcularResumenPago(10000, efectivo, 1);

    expect(resumenLista.descuentoPorcentaje).toBe(0);
    expect(resumenLista.recargoPorcentaje).toBe(0);
    expect(resumenLista.totalFinal).toBe(10000);

    const resumenConDesc = service.calcularResumenPago(10000, { ...efectivo, descuentoPorcentaje: 10 }, 1);
    expect(resumenConDesc.descuentoMonto).toBe(1000);
    expect(resumenConDesc.totalFinal).toBe(9000);
  });

  it('debería calcular recargos configurados en débito, transferencia y cuotas de crédito', () => {
    const debito = METODOS_PAGO_DEFAULT.find(m => m.id === 'tarjeta_debito')!;
    const transferencia = METODOS_PAGO_DEFAULT.find(m => m.id === 'transferencia')!;
    const credito = METODOS_PAGO_DEFAULT.find(m => m.id === 'tarjeta_credito')!;

    expect(service.calcularResumenPago(10000, debito, 1).totalFinal).toBe(10500);
    expect(service.calcularResumenPago(10000, transferencia, 1).totalFinal).toBe(10300);

    const tresCuotas = service.calcularResumenPago(10000, credito, 3);
    expect(tresCuotas.recargoPorcentaje).toBe(9);
    expect(tresCuotas.totalFinal).toBe(10900);
    expect(tresCuotas.montoCuota).toBe(Math.round(10900 / 3));

    const doceCuotas = service.calcularResumenPago(10000, credito, 12);
    expect(doceCuotas.recargoPorcentaje).toBe(25);
    expect(doceCuotas.totalFinal).toBe(12500);
    expect(doceCuotas.montoCuota).toBe(Math.round(12500 / 12));
  });

  it('debería detectar marcas de tarjeta correctamente', () => {
    expect(service.detectarMarcaTarjeta('4532 1234 5678 9012')).toBe('Visa');
    expect(service.detectarMarcaTarjeta('5412 1234 5678 9012')).toBe('Mastercard');
    expect(service.detectarMarcaTarjeta('3782 822463 10005')).toBe('American Express');
  });
});
