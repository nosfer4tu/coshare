import './StatusMessage.css'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/context.js'

// `message` is the error text as the request produced it (e.g. "Request failed: 500"); it is not translated.
export function ErrorMessage({ message }) {
    const t = useT()
    return (
        <div className="status-message status-message--error">
            <p className="status-message__title">{t('status.errorTitle')}</p>
            <p className="status-message__body">{message}</p>
            <Link to="/" className="status-message__link">{t('status.back')}</Link>
        </div>
    )
}

export function EmptyMessage({ title, body }) {
    const t = useT()
    return (
        <div className="status-message status-message--empty">
            <p className="status-message__title">{title ?? t('status.emptyTitle')}</p>
            <p className="status-message__body">{body ?? t('status.emptyBody')}</p>
            <Link to="/" className="status-message__link">{t('status.back')}</Link>
        </div>
    )
}
