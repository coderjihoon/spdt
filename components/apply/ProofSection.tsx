import Image from "next/image";
import { applyProofStats } from "@/data/apply";

export function ProofStatsSection() {
  return (
    <section id="proof" aria-label="숫자로 보는 상페닥터" className="relative isolate overflow-hidden rounded-t-[32px] bg-[#111318] text-white sm:rounded-t-[48px] lg:rounded-t-[56px]">
      <div className="absolute inset-x-0 top-0 h-[280px] [mask-image:linear-gradient(to_bottom,black_70%,transparent)] sm:h-[360px] lg:left-auto lg:aspect-[3/2] lg:h-full lg:[mask-image:linear-gradient(to_right,transparent,black_25%)]">
        <Image
          src="/proof-stats-meeting.webp"
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-right-top"
        />
      </div>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/20 via-[#111318]/80 to-[#111318] lg:from-30% lg:via-[#111318]/75 lg:via-55%" />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#111318]/65 via-transparent to-transparent" />
      <div className="relative mx-auto flex max-w-[1500px] flex-col gap-10 px-6 pb-20 pt-[220px] sm:gap-14 sm:px-10 sm:pb-28 sm:pt-[280px] lg:gap-16 lg:px-16 lg:pb-40 lg:pt-28">
        <h2 className="text-[38px] font-medium leading-[1.08] tracking-[-0.04em] text-white sm:text-[44px] lg:text-[52px]">
          숫자로 보는
          <br />
          상페닥터
        </h2>
        <div className="grid gap-8 md:grid-cols-3 md:gap-4 lg:gap-6">
          {applyProofStats.map((stat) => (
            <div key={stat.label} className="border-l border-white/40 pl-5 lg:pl-10">
              <p className="text-[clamp(2.75rem,5vw,5rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums text-white">{stat.value}</p>
              <p className="mt-5 text-[15px] leading-6 text-white/70 sm:text-[17px]">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-8 rounded-t-[32px] bg-white sm:h-12 sm:rounded-t-[48px]" />
    </section>
  );
}
