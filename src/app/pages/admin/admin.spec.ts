import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdminComponent } from './admin';
import { ProductoService } from '../../services/producto.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { METODOS_PAGO_DEFAULT } from '../../models/metodo-pago.model';

describe('AdminComponent', () => {
  let component: AdminComponent;
  let fixture: ComponentFixture<AdminComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [
        {
          provide: ProductoService,
          useValue: {
            getProductos: () => of([]),
            getPedidos: () => of([])
          }
        },
        {
          provide: MetodoPagoService,
          useValue: {
            getMetodosPago: () => of(METODOS_PAGO_DEFAULT.map(m => ({ ...m })))
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
