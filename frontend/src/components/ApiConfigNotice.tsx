import { useI18n } from '../i18n-context';
import { apiConfigIssue } from '../lib/api/config';

/**
 * Guest-facing equivalent of the staff login's config guard. Production builds
 * reject a bad VITE_API_URL, but a stale bundle can still be deployed, so show
 * a clear bilingual warning instead of letting every form fail silently.
 */
export function ApiConfigNotice() {
  const { t } = useI18n();

  if (!apiConfigIssue()) return null;

  return (
    <div
      role="alert"
      className="container-page mt-3 rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-800"
    >
      {t('common.apiConfig')}
    </div>
  );
}
