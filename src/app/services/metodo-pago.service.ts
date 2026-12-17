import { Injectable, inject } from '@angular/core';
import { Firestore, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { Observable } from 'rxjs';
import { FIRESTORE } from '../app.config';
import {
  MetodoPagoConfig,
  METODOS_PAGO_DEFAULT,
  PlanCuota,
  ResumenCalculoPago
} from '../models/metodo-pago.model';

@Injectable({ providedIn: 'root' })
export class MetodoPagoService {
  private firestore: Firestore = inject(FIRESTORE);
  private readonly docPath = 'configuracion/metodos_pago';

  /**
   * Escucha en tiempo real la configuración de métodos de pago desde Firestore.
   * Si aún no existe el documento o hay algún error, devuelve los valores por defecto.
   */
  getMetodosPago(): Observable<MetodoPagoConfig[]> {
    return new Observable<MetodoPagoConfig[]>((subscriber) => {
      const ref = doc(this.firestore, this.docPath);

      const unsubscribe = onSnapshot(
        ref,
        (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            const metodosGuardados = Array.isArray(data?.['metodos'])
              ? (data['metodos'] as MetodoPagoConfig[])
              : [];

            if (metodosGuardados.length > 0) {
              const combinados = this.combinarConDefaults(metodosGuardados);
              subscriber.next(combinados);
              return;
            }
          }
          subscriber.next(this.clonarDefaults());
        },
        (error) => {
          console.warn('No se pudo leer configuracion/metodos_pago, usando valores por defecto:', error);
          subscriber.next(this.clonarDefaults());
        }
      );

      return () => unsubscribe();
    });
  }

  /**
   * Guarda toda la configuración de métodos de pago en Firestore.
   */
  async guardarMetodosPago(metodos: MetodoPagoConfig[]): Promise<void> {
    const ref = doc(this.firestore, this.docPath);
    const saneados = metodos.map((m, idx) => this.sanearMetodo(m, idx));
    await setDoc(
      ref,
      {
        metodos: saneados,
        actualizadoEn: new Date()
      },
      { merge: true }
    );
  }

  /**
   * Restaura la configuración inicial en Firestore.
   */
  async restaurarPorDefecto(): Promise<void> {
    await this.guardarMetodosPago(this.clonarDefaults());
  }

  /**
   * Calcula subtotal, descuento, recargo (base + cuotas) y total final.
   */
  calcularResumenPago(
    subtotal: number,
    metodo: MetodoPagoConfig | null | undefined,
    cuotasSeleccionadas: number = 1
  ): ResumenCalculoPago {
    const base = Math.max(0, Math.round(subtotal));
    if (!metodo) {
      return {
        subtotal: base,
        descuentoPorcentaje: 0,
        descuentoMonto: 0,
        recargoPorcentaje: 0,
        recargoMonto: 0,
        totalFinal: base,
        cuotas: 1,
        montoCuota: base
      };
    }

    const descuentoPorcentaje = Math.max(0, Number(metodo.descuentoPorcentaje) || 0);
    const descuentoMonto = Math.round((base * descuentoPorcentaje) / 100);

    let recargoPorcentaje = Math.max(0, Number(metodo.recargoPorcentaje) || 0);
    let cuotas = 1;

    if (metodo.id === 'tarjeta_credito' && metodo.cuotasDisponibles?.length) {
      const plan: PlanCuota | undefined =
        metodo.cuotasDisponibles.find((c) => c.cuotas === cuotasSeleccionadas) ||
        metodo.cuotasDisponibles[0];
      if (plan) {
        cuotas = plan.cuotas;
        recargoPorcentaje += Math.max(0, Number(plan.recargoPorcentaje) || 0);
      }
    }

    const baseConDescuento = Math.max(0, base - descuentoMonto);
    const recargoMonto = Math.round((baseConDescuento * recargoPorcentaje) / 100);
    const totalFinal = Math.max(0, baseConDescuento + recargoMonto);
    const montoCuota = cuotas > 0 ? Math.round(totalFinal / cuotas) : totalFinal;

    return {
      subtotal: base,
      descuentoPorcentaje,
      descuentoMonto,
      recargoPorcentaje,
      recargoMonto,
      totalFinal,
      cuotas,
      montoCuota
    };
  }

  /**
   * Detecta la marca de tarjeta por los primeros dígitos.
   */
  detectarMarcaTarjeta(numero: string): string {
    const limpio = numero.replace(/\D/g, '');
    if (!limpio) return '';
    if (/^4/.test(limpio)) return 'Visa';
    if (/^(5[1-5]|2[2-7])/.test(limpio)) return 'Mastercard';
    if (/^3[47]/.test(limpio)) return 'American Express';
    if (/^589562/.test(limpio)) return 'Naranja';
    if (/^6042|^6271/.test(limpio)) return 'Cabal';
    return 'Tarjeta';
  }

  clonarDefaults(): MetodoPagoConfig[] {
    return METODOS_PAGO_DEFAULT.map((m) => ({
      ...m,
      cuotasDisponibles: m.cuotasDisponibles
        ? m.cuotasDisponibles.map((c) => ({ ...c }))
        : undefined
    }));
  }

  private combinarConDefaults(guardados: MetodoPagoConfig[]): MetodoPagoConfig[] {
    const mapGuardados = new Map(guardados.map((m) => [m.id, m]));
    const resultado = METODOS_PAGO_DEFAULT.map((def) => {
      const saved = mapGuardados.get(def.id);
      if (!saved) {
        return {
          ...def,
          cuotasDisponibles: def.cuotasDisponibles
            ? def.cuotasDisponibles.map((c) => ({ ...c }))
            : undefined
        };
      }
      return {
        ...def,
        ...saved,
        descuentoPorcentaje: Number(saved.descuentoPorcentaje) || 0,
        recargoPorcentaje: Number(saved.recargoPorcentaje) || 0,
        orden: Number(saved.orden) || def.orden,
        cuotasDisponibles:
          def.id === 'tarjeta_credito'
            ? (saved.cuotasDisponibles && saved.cuotasDisponibles.length > 0
                ? saved.cuotasDisponibles.map((c) => ({
                    cuotas: Number(c.cuotas) || 1,
                    recargoPorcentaje: Math.max(0, Number(c.recargoPorcentaje) || 0)
                  }))
                : def.cuotasDisponibles?.map((c) => ({ ...c })))
            : undefined
      };
    });

    return resultado.sort((a, b) => a.orden - b.orden);
  }

  private sanearMetodo(m: MetodoPagoConfig, idx: number): MetodoPagoConfig {
    const limpio: MetodoPagoConfig = {
      id: m.id,
      nombre: (m.nombre || '').trim(),
      descripcion: (m.descripcion || '').trim(),
      icono: m.icono,
      color: m.color,
      activo: Boolean(m.activo),
      descuentoPorcentaje: Math.min(90, Math.max(0, Number(m.descuentoPorcentaje) || 0)),
      recargoPorcentaje: Math.min(200, Math.max(0, Number(m.recargoPorcentaje) || 0)),
      orden: Number(m.orden) || idx + 1,
      instrucciones: (m.instrucciones || '').trim()
    };

    if (m.alias !== undefined) limpio.alias = m.alias.trim();
    if (m.cvu !== undefined) limpio.cvu = m.cvu.trim();
    if (m.titular !== undefined) limpio.titular = m.titular.trim();
    if (m.banco !== undefined) limpio.banco = m.banco.trim();

    if (m.id === 'tarjeta_credito' && m.cuotasDisponibles) {
      limpio.cuotasDisponibles = m.cuotasDisponibles
        .filter((c) => Number(c.cuotas) >= 1)
        .map((c) => ({
          cuotas: Math.floor(Number(c.cuotas)),
          recargoPorcentaje: Math.min(200, Math.max(0, Number(c.recargoPorcentaje) || 0))
        }))
        .sort((a, b) => a.cuotas - b.cuotas);
    }

    return limpio;
  }
}
