import { applySiteConfig } from "@/data/apply";

export function FormSection() {
  return (
    <section id="diagnosis-form" className="px-4 py-14 sm:px-6 lg:px-10 lg:py-24">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center rounded-[20px] bg-[radial-gradient(circle_at_18%_25%,rgba(255,255,255,0.22),transparent_30%),radial-gradient(circle_at_70%_85%,rgba(153,202,255,0.3),transparent_25%),linear-gradient(135deg,#1883FF_0%,#004EE0_70%)] px-5 py-14 text-center text-white sm:px-8 lg:py-20">
        <h2 className="text-[38px] font-medium leading-[1.08] tracking-[-0.05em] sm:text-[44px] lg:text-[52px]">지금 막히는 곳부터<br />확인해보세요.</h2>
        <p className="mt-5 text-[16px] leading-7 text-white/85 [text-wrap:balance] [word-break:keep-all]">제품 URL이나 상세페이지 이미지 하나만 카톡으로 보내주세요.</p>
        <a href={applySiteConfig.ctaHref} target="_blank" rel="noopener noreferrer" className="mt-8 flex h-14 w-full max-w-[360px] items-center justify-center rounded-[12px] bg-white px-6 text-[15px] font-medium text-[#004EE0] transition-colors hover:bg-[#E3F2FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          무료 진단 시작하기
        </a>
      </div>
    </section>
  );
}
