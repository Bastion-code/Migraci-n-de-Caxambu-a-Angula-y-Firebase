import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Tienda } from './tienda';
import { ProductoService } from '../../services/producto.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { METODOS_PAGO_DEFAULT } from '../../models/metodo-pago.model';

describe('Tienda', () => {
  let component: Tienda;
  let fixture: ComponentFixture<Tienda>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Tienda],
      providers: [
        {
          provide: ProductoService,
          useValue: {
            getProductos: () => of([]),
            finalizarCompra: vi.fn().mockResolvedValue({
              numeroCompra: 'CAX-1234',
              fechaHora: '16/12/2026',
              total: 9000
            })
          }
        },
        {
          provide: MetodoPagoService,
          useValue: {
            getMetodosPago: () => of(METODOS_PAGO_DEFAULT.map(m => ({ ...m }))),
            calcularResumenPago: (subtotal: number, metodo: any, cuotas: number = 1) =>
              MetodoPagoService.prototype.calcularResumenPago(subtotal, metodo, cuotas),
            detectarMarcaTarjeta: (num: string) =>
              MetodoPagoService.prototype.detectarMarcaTarjeta(num)
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Tienda);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('debería mantener procesandoPago en true durante finalizarCompra y bloquear envíos duplicados', async () => {
    const efectivo = METODOS_PAGO_DEFAULT.find(m => m.id === 'efectivo')!;
    component.seleccionarMetodo(efectivo);
    component.pagoJusto = true;

    let estadoDuranteFinalizar = false;
    let resolverFinalizar!: (valor: boolean) => void;
    const finalizarSpy = vi.spyOn(component, 'finalizarCompra').mockImplementation(() => {
      estadoDuranteFinalizar = component.procesandoPago();
      return new Promise<boolean>((resolve) => {
        resolverFinalizar = resolve;
      });
    });

    const primeraLlamada = component.confirmarPago();
    const segundaLlamada = component.confirmarPago(); // debe ser ignorada por procesandoPago() === true

    await new Promise(resolve => setTimeout(resolve, 1100));

    expect(estadoDuranteFinalizar).toBe(true);
    expect(component.procesandoPago()).toBe(true);
    expect(finalizarSpy).toHaveBeenCalledTimes(1);

    resolverFinalizar(true);
    await Promise.all([primeraLlamada, segundaLlamada]);

    expect(component.procesandoPago()).toBe(false);
    expect(component.mostrarPago()).toBe(false);
  });
});
