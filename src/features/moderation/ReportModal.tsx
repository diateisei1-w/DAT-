import { useState } from 'react';
import { Modal } from '../../design-system/primitives/Modal';
import { Button } from '../../design-system/primitives/Button';
import { REPORT_REASONS } from '../../config/validationConstants';
import { submitReport } from '../../services/moderationService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { ReportReason, ReportTarget } from '../../types/domain';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
  targetTitle: string;
}

export function ReportModal({ open, onClose, targetType, targetId, targetTitle }: ReportModalProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const { dict: t } = useI18n();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reasonLabels: Record<ReportReason, string> = {
    spam: t.moderation.reasonSpam,
    harassment: t.moderation.reasonHarassment,
    plagiarism: t.moderation.reasonPlagiarism,
    copyright: t.moderation.reasonCopyright,
    illegal_content: t.moderation.reasonIllegalContent,
    minor_safety: t.moderation.reasonMinorSafety,
    age_rating: t.moderation.reasonAgeRating,
    impersonation: t.moderation.reasonImpersonation,
    inappropriate: t.moderation.reasonInappropriate,
    other: t.moderation.reasonOther,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify(t.story.signInRequired, 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitReport({
        reporterId: user.uid,
        targetType,
        targetId,
        targetTitle,
        reason,
        details,
      });
      notify(t.moderation.reportSubmitted, 'success');
      setDetails('');
      onClose();
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.moderation.reportModalTitle}
      subtitle={`${t.moderation.reportModalSubtitle} (${targetTitle})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="vellum-muted text-xs leading-relaxed">
          {t.moderation.humanReviewNotice}
        </p>

        <div className="space-y-1.5">
          <label htmlFor="report-reason" className="vellum-muted text-xs font-medium">
            {t.moderation.reportReason}
          </label>
          <select
            id="report-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as ReportReason)}
            className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
          >
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {reasonLabels[r]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="report-details" className="vellum-muted text-xs font-medium">
            {t.moderation.reportDetails}
          </label>
          <textarea
            id="report-details"
            rows={4}
            maxLength={1000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
          />
          <p className="vellum-soft text-right font-mono text-[11px] vellum-tabular">
            {details.length} / 1000
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button variant="danger" type="submit" loading={submitting}>
            {t.moderation.reportSubmit}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
