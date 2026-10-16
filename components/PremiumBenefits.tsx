export default function PremiumBenefits({ login = false }: { login?: boolean }) {
  return <aside className="relative flex flex-col justify-center overflow-hidden bg-[#292039] px-7 py-12 text-white sm:px-12 lg:min-h-screen lg:px-16 xl:px-24">
    <div aria-hidden="true" className="absolute -right-20 -top-24 h-72 w-72 rounded-full border-[40px] border-[#ff7462]/20" />
    <div aria-hidden="true" className="absolute -bottom-28 -left-20 h-64 w-64 rounded-full border-[36px] border-[#b8a3ef]/15" />
    <div className="relative mx-auto w-full max-w-lg">
      <h2 className="text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl xl:text-6xl">{login ? <>Your images.<br /><span className="text-[#ffbd75]">More possibilities.</span></> : <>Keep every<br /><span className="text-[#ffbd75]">little detail.</span></>}</h2>
      <p className="mt-6 max-w-md text-base leading-7 text-[#ded6eb]">{login ? "Remove backgrounds, blur distractions, and get your photos ready to share." : <>Get <strong className="font-semibold text-white">full-size PNG downloads</strong> and work through more images with Premium.</>}</p>
      <ul className="mt-10 space-y-7">
        {(login ? [["Make it yours", "Remove backgrounds or blur them in a few clicks."], ["Work through a whole folder", "Compress, resize, and convert JPG, PNG, and WebP."], ["Pick up where you left off", "Manage your Premium plan from your account."]] : [["Original-size downloads", "Background Remover + Blur Photo Background."], ["200 images each month", "Shared across both background tools."], ["Up to 100 images per batch", "Compress, resize, or convert locally. Separate from your AI allowance."]]).map(([title, detail], i) => <li key={title} className="flex gap-4"><span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${i === 0 ? "bg-[#ffbd75] text-[#292039]" : i === 1 ? "bg-[#bba7ed] text-[#292039]" : "bg-[#8bd9c1] text-[#292039]"}`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4"><path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round" /></svg></span><div><p className="text-lg font-semibold">{title}</p><p className="mt-1 text-sm leading-6 text-[#ded6eb]">{detail.split(/(JPG|PNG|WebP)/g).map((text, index) => /^(JPG|PNG|WebP)$/.test(text) ? <strong key={index} className="font-semibold text-white">{text}</strong> : text)}</p></div></li>)}
      </ul>
      {!login && <p className="mt-10 border-t border-white/20 pt-5 text-sm leading-6 text-[#ded6eb]">Try a free preview first. Premium preserves your photo’s original dimensions; cutout quality stays the same.</p>}
    </div>
  </aside>;
}
