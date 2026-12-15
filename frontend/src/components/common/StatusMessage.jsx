import './StatusMessage.css'
import { Link } from 'react-router-dom'
import { useEffect } from 'react'
import { useT } from '../../i18n/context.js'

// `message` is the technical text the request produced (e.g. "Request failed: 500"). It goes to the
// console only; the screen shows one plain sentence in the page language.
export function ErrorMessage({ message }) {
    const t = useT()
    useEffect(() => {
        if (message) console.error(message)
    }, [message])
    return (
        <div className="status-message status-message--error">
            <p className="status-message__title">{t('status.errorTitle')}</p>
            <p className="status-message__body">{t('status.errorBody')}</p>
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
