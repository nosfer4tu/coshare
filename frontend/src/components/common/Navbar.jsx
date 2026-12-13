import './Navbar.css'
import { Link } from 'react-router-dom';
import LanguageSwitcher from './LanguageSwitcher';
import { useT } from '../../i18n/context.js';
function Navbar(){
    const t = useT();
    return(
        <nav className="navbar">
            <div className="navbar__inner">
                <Link to="/" className="navbar__logo">CoShare.jp</Link>
                <span className="navbar__tagline">同じ便、なぜ価格が違う？</span>
                <Link to="/verification" className="navbar__link">{t('nav.dataValidation')}</Link>
                <LanguageSwitcher />
            </div>
        </nav>
    )
}

export default Navbar;