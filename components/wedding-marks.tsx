export function FloralMark({ className = "" }: { className?: string }) {
  return <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M32 5c4.8 9.3 9.5 14 18.8 18.8C41.5 28.6 36.8 33.3 32 42.6 27.2 33.3 22.5 28.6 13.2 23.8 22.5 19 27.2 14.3 32 5Z" stroke="currentColor" strokeWidth="1.25"/>
    <path d="M32 22c2.7 4.9 5.1 7.3 10 10-4.9 2.7-7.3 5.1-10 10-2.7-4.9-5.1-7.3-10-10 4.9-2.7 7.3-5.1 10-10Z" stroke="currentColor" strokeWidth="1.25"/>
    <circle cx="32" cy="32" r="2" fill="currentColor"/><circle cx="32" cy="32" r="25" stroke="currentColor" strokeWidth=".7" strokeDasharray="1.5 3"/>
  </svg>;
}

export function MandapIllustration() {
  return <svg className="mandap-illustration" viewBox="0 0 720 440" role="img" aria-label="A quiet illustrated mandap framed by Nashik hills at sunset">
    <defs><linearGradient id="evening" x1="360" y1="0" x2="360" y2="440" gradientUnits="userSpaceOnUse"><stop stopColor="#ead7b4"/><stop offset="1" stopColor="#f6eddd"/></linearGradient><linearGradient id="hills" x1="0" y1="260" x2="700" y2="400" gradientUnits="userSpaceOnUse"><stop stopColor="#a6a486"/><stop offset="1" stopColor="#506858"/></linearGradient></defs>
    <path fill="url(#evening)" d="M0 0h720v440H0z"/><circle cx="565" cy="112" r="50" fill="#c7a05e" opacity=".7"/><circle cx="565" cy="112" r="73" stroke="#b39255" strokeOpacity=".4"/>
    <path d="M0 290c100-50 170-53 250-29 70 21 125-36 225-37 91-1 153 35 245 0v216H0V290Z" fill="#a49d7d"/><path d="M0 335c94-64 169-75 256-44 85 30 130-48 237-39 83 7 145 44 227 9v179H0V335Z" fill="url(#hills)"/><path d="M0 383c111-25 173-23 245 7 97 41 149 3 237-18 97-23 151 10 238 26v42H0v-57Z" fill="#314b40"/>
    <path d="M221 385V213c0-77 54-124 139-124s139 47 139 124v172" fill="#f6f0e5" stroke="#722c37" strokeWidth="2"/><path d="M241 385V213c0-63 45-101 119-101s119 38 119 101v172" fill="none" stroke="#b39255" strokeWidth="2"/><path d="M263 385V218c0-48 34-76 97-76s97 28 97 76v167" fill="#efe1c7" stroke="#a98754" strokeWidth="1.5"/><path d="M282 385V225c0-34 27-55 78-55s78 21 78 55v160" fill="#f8f1e3" stroke="#752b35" strokeWidth="1.5"/>
    <path d="M220 211h280M233 201h254" stroke="#752b35" strokeWidth="2.5"/><path d="M229 205c24-15 40-22 60-29m161 0c20 7 36 14 60 29" stroke="#b39255" strokeWidth="2"/><g fill="#a03f46"><circle cx="260" cy="198" r="4"/><circle cx="300" cy="183" r="4"/><circle cx="440" cy="183" r="4"/><circle cx="480" cy="198" r="4"/></g>
    <path d="M332 339c0-31 10-47 28-49 18 2 28 18 28 49l-5 46h-46l-5-46Z" fill="#812d3b"/><path d="M338 324c-4-28 4-43 22-43s26 15 22 43c-8 7-14 10-22 10s-14-3-22-10Z" fill="#c99b77"/><path d="M338 319c4-23 12-34 22-34s18 11 22 34c-9-5-15-14-22-19-7 5-13 14-22 19Z" fill="#302927"/><ellipse cx="360" cy="393" rx="157" ry="13" fill="#263d33" opacity=".28"/>
    <path d="M0 420h720" stroke="#b39255" strokeOpacity=".7"/><g fill="#e8cf9f" stroke="#b39255"><circle cx="184" cy="392" r="6"/><circle cx="196" cy="402" r="4"/><circle cx="535" cy="394" r="6"/><circle cx="522" cy="404" r="4"/></g>
  </svg>;
}
