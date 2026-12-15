import { snapshotNoticeText } from '../../utils/snapshotNotice';
import { useLanguage } from '../../i18n/context.js';
import './SnapshotNotice.css';

// Shown only when the response is a saved snapshot, as the second line of TestDataNotice.
function SnapshotNotice({ capturedAt }) {
    const { lang } = useLanguage();
    const text = snapshotNoticeText(capturedAt, lang);
    if (!text) return null;

    return (
        <div className="snapshot-notice" role="status">
            <p className="snapshot-notice__text">{text}</p>
        </div>
    );
}

export default SnapshotNotice;
