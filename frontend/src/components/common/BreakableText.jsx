import { Fragment } from 'react';

// Text with "|" marking where a line may break: each mark becomes a <wbr />. Japanese has no spaces
// to break at, so its dictionary text carries the marks; English and Portuguese text has none and
// breaks at its spaces.
function BreakableText({ text }) {
    return text.split('|').map((part, index) => (
        <Fragment key={index}>
            {index > 0 && <wbr />}
            {part}
        </Fragment>
    ));
}

export default BreakableText;
