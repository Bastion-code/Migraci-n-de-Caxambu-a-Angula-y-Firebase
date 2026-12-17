import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Soporte } from './soporte';

describe('Soporte', () => {
  let component: Soporte;
  let fixture: ComponentFixture<Soporte>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Soporte],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(Soporte);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
