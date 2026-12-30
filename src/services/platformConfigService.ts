import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type { PlatformConfig, SubscriptionPlanConfig } from '../types/domain';

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'free',
    nameEn: 'Reader & Writer',
    nameFr: 'Lecteur & Auteur',
    nameEs: 'Lector y Autor',
    monthlyPriceCents: 0,
    annualPriceCents: 0,
    currency: 'EUR',
    trialDays: 0,
    active: true,
    offlineStoryLimit: 10,
    highlightsEn: [
      'Read the full public catalog with customizable typography',
      'Publish unlimited stories, chapters, and series',
      'Join book clubs, comment, and message readers',
      'Up to 10 downloaded stories for offline reading',
      'Full offline drafting with conflict-safe cloud sync',
    ],
    highlightsFr: [
      'Accès complet au catalogue public et typographie personnalisable',
      'Publication illimitée d’histoires, chapitres et séries',
      'Accès aux clubs de lecture, commentaires et messagerie',
      'Jusqu’à 10 histoires téléchargées hors ligne',
      'Rédaction hors ligne avec synchronisation sans perte',
    ],
    highlightsEs: [
      'Acceso completo al catálogo público y tipografía personalizable',
      'Publicación ilimitada de historias, capítulos y series',
      'Acceso a clubes de lectura, comentarios y mensajería',
      'Hasta 10 historias descargadas sin conexión',
      'Escritura sin conexión con sincronización segura',
    ],
  },
  {
    id: 'supporter',
    nameEn: 'Supporter',
    nameFr: 'Soutien',
    nameEs: 'Colaborador',
    monthlyPriceCents: 499,
    annualPriceCents: 4900,
    currency: 'EUR',
    trialDays: 7,
    active: true,
    offlineStoryLimit: 50,
    highlightsEn: [
      'Everything in the Free tier',
      'Up to 50 downloaded stories for offline travel reading',
      'Unlimited custom reader presets & typography themes',
      'Extended manuscript version history snapshots',
      'Supporter profile emblem (no algorithmic ranking boost)',
    ],
    highlightsFr: [
      'Tout ce qui est inclus dans l’offre gratuite',
      'Jusqu’à 50 histoires téléchargées hors ligne',
      'Préréglages et thèmes de lecture illimités',
      'Historique étendu des versions de manuscrits',
      'Emblème Soutien (sans avantage algorithmique artificiel)',
    ],
    highlightsEs: [
      'Todo lo incluido en el plan gratuito',
      'Hasta 50 historias descargadas sin conexión',
      'Ajustes y temas de lectura ilimitados',
      'Historial ampliado de versiones de manuscritos',
      'Distintivo de Colaborador (sin alteración del ranking)',
    ],
  },
  {
    id: 'patron',
    nameEn: 'Literary Patron',
    nameFr: 'Mécène Littéraire',
    nameEs: 'Mecenas Literario',
    monthlyPriceCents: 999,
    annualPriceCents: 9900,
    currency: 'EUR',
    trialDays: 7,
    active: true,
    offlineStoryLimit: 250,
    highlightsEn: [
      'Everything in Supporter',
      'Up to 250 downloaded stories for offline archives',
      'Early access to editorial collections & seasonal salons',
      'Priority support for copyright & author operations',
      'Eligible for direct author patronage once enabled',
    ],
    highlightsFr: [
      'Tout ce qui est inclus dans l’offre Soutien',
      'Jusqu’à 250 histoires téléchargées hors ligne',
      'Accès anticipé aux collections éditoriales et salons',
      'Support prioritaire pour droits d’auteur et publication',
      'Éligible au mécénat direct des auteurs dès activation',
    ],
    highlightsEs: [
      'Todo lo incluido en Colaborador',
      'Hasta 250 historias descargadas sin conexión',
      'Acceso anticipado a colecciones editoriales y salones',
      'Soporte prioritario para derechos de autor y publicación',
      'Elegible para patrocinio directo a autores al activarse',
    ],
  },
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  id: 'platform',
  paymentsEnabled: false,
  paymentProvider: 'none',
  monetizationEnabled: false,
  platformCommissionPct: 15,
  minimumPayoutCents: 2500,
  regionalNoticeEn: 'Available globally where permitted by local law. Paid billing and author payouts remain disabled pending payment processor activation and regional tax review.',
  regionalNoticeFr: 'Accessible dans les régions autorisées par la loi locale. Les paiements et versements auteurs restent désactivés en attente du prestataire de paiement et de la revue fiscale.',
  regionalNoticeEs: 'Disponible en las regiones permitidas por la ley local. La facturación de pago y los pagos a autores permanecen desactivados hasta activar la pasarela y la revisión fiscal.',
  availableRegions: ['EU', 'UK', 'US', 'CA', 'FR', 'ES'],
  termsLastUpdated: '2026-12-30',
  privacyContactEmail: 'privacy@example.org',
  copyrightAgentEmail: 'copyright@example.org',
  plans: DEFAULT_SUBSCRIPTION_PLANS,
  updatedAt: null,
};

export async function loadPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snap = await getDoc(doc(db, 'config', 'platform'));
    if (!snap.exists()) return DEFAULT_PLATFORM_CONFIG;
    const data = snap.data() as Partial<PlatformConfig>;
    return {
      ...DEFAULT_PLATFORM_CONFIG,
      ...data,
      plans: Array.isArray(data.plans) && data.plans.length > 0 ? data.plans : DEFAULT_SUBSCRIPTION_PLANS,
      availableRegions: Array.isArray(data.availableRegions)
        ? data.availableRegions
        : DEFAULT_PLATFORM_CONFIG.availableRegions,
    };
  } catch {
    return DEFAULT_PLATFORM_CONFIG;
  }
}

export async function savePlatformConfig(
  actorId: string,
  config: Omit<PlatformConfig, 'id' | 'updatedAt'>
): Promise<void> {
  const path = 'config/platform';
  const safeCommission = Math.min(40, Math.max(0, Math.round(config.platformCommissionPct)));
  const safeMinPayout = Math.max(500, Math.round(config.minimumPayoutCents));
  try {
    await setDoc(doc(db, 'config', 'platform'), {
      id: 'platform',
      paymentsEnabled: Boolean(config.paymentsEnabled),
      paymentProvider: config.paymentProvider,
      monetizationEnabled: Boolean(config.monetizationEnabled),
      platformCommissionPct: safeCommission,
      minimumPayoutCents: safeMinPayout,
      regionalNoticeEn: config.regionalNoticeEn.trim().slice(0, 600),
      regionalNoticeFr: config.regionalNoticeFr.trim().slice(0, 600),
      regionalNoticeEs: config.regionalNoticeEs.trim().slice(0, 600),
      availableRegions: config.availableRegions.slice(0, 40),
      termsLastUpdated: config.termsLastUpdated.trim().slice(0, 32),
      privacyContactEmail: config.privacyContactEmail.trim().slice(0, 120),
      copyrightAgentEmail: config.copyrightAgentEmail.trim().slice(0, 120),
      plans: config.plans,
      updatedAt: serverTimestamp(),
    });
    const logId = makeId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId,
      action: 'config.platform_update',
      targetId: 'platform',
      summary: `Updated platform config (payments=${config.paymentsEnabled}, monetization=${config.monetizationEnabled}, fee=${safeCommission}%)`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function formatMoneyCents(amountCents: number, currency = 'EUR', locale = 'en'): string {
  if (amountCents === 0) return locale === 'fr' ? 'Gratuit' : locale === 'es' ? 'Gratis' : 'Free';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(amountCents / 100);
  } catch {
    return `${(amountCents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}
