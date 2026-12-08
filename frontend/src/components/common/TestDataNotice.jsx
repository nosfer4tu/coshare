import { SHOW_TEST_DATA_NOTICE } from '../../constants/testDataNotice';
import './TestDataNotice.css';

// `variant="card"` is the rounded note of the results page; without it, the ruled notice.
// `detail` is a second line inside the same box; it stays even when the notice is switched off.
function TestDataNotice({ children, detail, variant }) {
    if (!SHOW_TEST_DATA_NOTICE && !detail) return null;

    return (
        <div className={`test-data-notice${variant ? ` test-data-notice--${variant}` : ''}`} role="note">
            {SHOW_TEST_DATA_NOTICE && <p className="test-data-notice__text">{children}</p>}
            {detail}
        </div>
    );
}

export default TestDataNotice;
