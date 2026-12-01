import './SkyscannerLink.css';

// A link to Skyscanner's results for one route and date. It cannot point at a single flight,
// which the title says.
function SkyscannerLink({ href }) {
    return (
        <a
            className="skyscanner-link"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title="同じ路線・日付の検索結果を開きます(この便だけの検索ではありません)"
        >
            Skyscannerで販売サイトを比べる ↗
        </a>
    );
}

export default SkyscannerLink;
