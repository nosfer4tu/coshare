import './NavBar.css'
import { Link, NavLink } from 'react-router-dom';
import LanguageSwitcher from './LanguageSwitcher';
import { useT } from '../../i18n/context.js';

// A small GapBar: a fare block, and under it the same block followed by the dashed gap.
function LogoMark() {
    return (
        <span className="navbar__mark" aria-hidden="true">
            <span className="navbar__mark-row"><span className="navbar__mark-base" /></span>
            <span className="navbar__mark-row">
                <span className="navbar__mark-base" />
                <span className="navbar__mark-gap" />
            </span>
        </span>
    );
}

function Navbar(){
    const t = useT();
    return(
        <nav className="navbar">
            <div className="navbar__inner">
                <Link to="/" className="navbar__brand">
                    <LogoMark />
                    <span className="navbar__wordmark">CoShare<span className="navbar__tld">.jp</span></span>
                </Link>
                <div className="navbar__links">
                    <NavLink to="/about" className="navbar__link">{t('nav.about')}</NavLink>
                    <NavLink to="/verification" className="navbar__link">{t('nav.dataValidation')}</NavLink>
                </div>
                <LanguageSwitcher />
            </div>
        </nav>
    )
}

export default Navbar;
