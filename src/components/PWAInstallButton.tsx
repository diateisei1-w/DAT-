import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n/I18nContext';
import { Button } from '../design-system/primitives/Button';

export function PWAInstallButton() {
  const { canInstall, promptInstall } = usePWAInstall();
  const { dict: t } = useI18n();

  if (!canInstall) return null;

  return (
    <Button variant="glass" size="sm" onClick={promptInstall}>
      <Download className="h-3.5 w-3.5" />
      <span>{t.offline.installApp}</span>
    </Button>
  );
}
