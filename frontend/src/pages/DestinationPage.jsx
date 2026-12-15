import { useT } from "../i18n/context.js";

function DestinationPage(){
    const t = useT();
    return (
        <h1>{t('destination.title')}</h1>
    )
}

export default DestinationPage;
