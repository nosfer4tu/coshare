// A sentence with one {name} mark, the mark replaced by an element: "Skyscannerの価格の確認日 {date}" with the
// date in its own <span>. Without the mark the text is shown as it is.
function Slot({ text, name, children }) {
    const [before, after = ''] = text.split(`{${name}}`);
    return <>{before}{children}{after}</>;
}

export default Slot;
