'use client'
import { usePathname } from 'next/navigation'
import { contactPath } from '@/lib/text'

// The dictionary's footer: the same markup as yaasa templates/index.html <footer class="site-footer">
// (styles in /Static/css/site.css, which the forum loads). Its links leave the forum for the site:
// "ఒక్క పదం చేర్చండి" opens the site's add-word form (/?add=<from>, like the header's button) and
// సంప్రదించండి the contact page, told which forum page the visitor was on (hence a client
// component: the layout doesn't know the page's address).
export default function Footer() {
  const path = usePathname()
  return (
    <footer className="site-footer">
      <div className="site-footer-main">
        <div className="site-footer-brand">
          <a href="/" className="site-footer-logo"><img src="/Static/images/yaasalu-granary.svg" alt="" width="44" height="44" /><span>యాసలు</span></a>
          <p className="site-footer-about">తెలుగువారి కోసం తెలుగువారే రాస్తున్న సజీవ నిఘంటువు.
            <span className="site-footer-en" lang="en">A Living Telugu Slang Dictionary of the Telugu people by the Telugu people.</span>
            <span className="site-footer-tag">మీకు తెలిసిన <a href="/?add=forum_footer">ఒక్క పదం చేర్చండి: ఈ చుట్టుగాదిలో</a></span></p>
          <nav className="site-footer-social" aria-label="Social">
            <a href="https://fb.com/yaasalu" title="Facebook" aria-label="Facebook"><i className="fab fa-facebook"></i></a>
            <a href="https://instagram.com/yaasalu" title="Instagram" aria-label="Instagram"><i className="fab fa-instagram"></i></a>
            <a href="https://twitter.com/yaasalu2" title="Twitter" aria-label="Twitter"><i className="fab fa-twitter"></i></a>
            <a href="https://www.youtube.com/channel/UCGTWtPimTocvDGa5xSZi_uA" title="YouTube" aria-label="YouTube"><i className="fab fa-youtube"></i></a>
          </nav>
        </div>
        <div className="site-footer-cols">
          <nav className="site-footer-col" aria-label="యాసలు">
            <h2>యాసలు</h2>
            <a href="/maagurinchi">మా గురించి</a>
            <a href="/maagurinchi#maa-chihnam">మా చిహ్నం</a>
            <a href="/contributors">మాటలు అందించినవాళ్ళు</a>
            <a href="/requests">అర్థం కావాల్సిన పదాలు</a>
          </nav>
          <nav className="site-footer-col" aria-label="మరిన్ని">
            <h2>మరిన్ని</h2>
            <a href="/racchabanda">రచ్చబండ</a>
            <a href="/blog/">బ్లాగు</a>
          </nav>
          <nav className="site-footer-col" aria-label="సంప్రదించండి">
            <h2>సంప్రదించండి</h2>
            <a href={contactPath(path)}>మీ మాట చెప్పండి (Contact us)</a>
          </nav>
        </div>
      </div>
      <div className="footer-copyright">© 2020–{new Date().getFullYear()} <a href="https://www.yaasalu.com/">yaasalu.com</a></div>
    </footer>
  )
}
