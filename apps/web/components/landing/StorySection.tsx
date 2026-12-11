import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";

function TimeBadge({ label }: { label: string }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full bg-brand-strong px-3 py-1.5 text-[#FFFAF0]">
      <Icon name="clock" size={14} className="text-accent" />
      <span className="text-[12px] font-bold tracking-[0.06em] uppercase">
        {label}
      </span>
    </div>
  );
}

function TimelineMarker() {
  return (
    <div
      aria-hidden="true"
      className="hidden flex-col items-center self-stretch lg:flex"
    >
      <div
        data-gsap="story-dot"
        className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-brand-subtle will-change-transform"
      >
        <div className="h-3.5 w-3.5 rounded-full bg-brand" />
      </div>
    </div>
  );
}

function SmsLockScreen({
  time,
  date,
  message,
}: {
  time: string;
  date: string;
  message: string;
}) {
  return (
    <div className="w-full max-w-[360px] rounded-[34px] bg-gradient-to-b from-[#1C4233] to-[#0D1A14] px-5 py-7 text-[#FFFAF0] shadow-lg">
      <p className="text-center text-[56px] font-semibold leading-none tracking-[-0.02em] tabular-nums">
        {time}
      </p>
      <p className="mt-2 text-center text-[15px] text-[#FFFAF0]/75">{date}</p>
      <div className="mt-5 rounded-[20px] bg-[#FFFAF0]/95 p-4 text-ink shadow-md">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-[6px] bg-brand text-[#FFFAF0]">
            <Icon name="bell" size={12} />
          </span>
          <span className="flex-1 text-[11px] font-bold tracking-[0.06em] text-ink-secondary uppercase">
            MESSAGES
          </span>
          <span className="text-[12px] font-medium text-ink-tertiary">now</span>
        </div>
        <p className="mt-2 text-[15px] font-semibold text-ink">
          Ama Provisions
        </p>
        <p className="mt-1 text-[14px] leading-[21px] text-ink">{message}</p>
      </div>
    </div>
  );
}

function AddCreditPhoneMockup() {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "Del"];

  return (
    <div
      aria-label="Ka Book Add Credit screen preview"
      className="w-[290px] rounded-[42px] bg-[#0A0F0D] p-[10px] shadow-lg"
    >
      <div className="relative overflow-hidden rounded-[32px] bg-[#787D75] pt-12">
        <span className="absolute left-4 top-2.5 text-[11px] font-semibold text-ink">
          9:41
        </span>
        <div className="rounded-t-[18px] bg-surface px-3.5 pb-4 pt-2">
          <div className="mx-auto h-1 w-8 rounded-full bg-line-strong" />

          <div className="mt-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-brand">
              <Icon name="x" size={13} />
              Cancel
            </span>
            <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[10px] font-medium text-ink-secondary">
              Step 1 of 2
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <Avatar
              name="Kofi Mensah"
              size="small"
              tone="clay"
              className="h-8 w-8 shrink-0"
            />
            <div>
              <p className="text-[13px] font-semibold leading-tight text-ink">
                Kofi Mensah
              </p>
              <p className="text-[11px] font-medium text-ink-secondary">
                Owes GH₵ 120.00
              </p>
            </div>
          </div>

          <p className="mt-3 text-[15px] font-bold text-ink">
            How much did Kofi take?
          </p>

          <div className="mt-2 flex items-center gap-1.5 rounded-md border-[1.5px] border-focus bg-surface px-3.5 py-2.5">
            <span className="text-[15px] font-bold text-ink-tertiary">GH₵</span>
            <span className="text-[24px] font-extrabold tabular-nums text-ink">
              50.00
            </span>
            <span className="h-6 w-[2px] rounded-full bg-brand" />
          </div>

          <p className="mt-1.5 text-[11px] text-ink-secondary">
            After this, Kofi will owe GH₵ 170.00
          </p>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {keys.map((key) => (
              <div
                key={key}
                className="flex h-10 items-center justify-center rounded-sm border border-line bg-surface text-[14px] font-bold text-ink"
              >
                {key === "Del" ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ink-secondary">
                    <Icon name="arrow-left" size={12} />
                    Del
                  </span>
                ) : (
                  key
                )}
              </div>
            ))}
          </div>

          <div className="mt-3 flex h-10 items-center justify-center rounded-md bg-brand text-[12px] font-bold text-on-brand">
            Next
          </div>
        </div>
      </div>
    </div>
  );
}

export function StorySection() {
  return (
    <section
      id="story"
      aria-labelledby="story-heading"
      className="bg-canvas px-5 py-20 sm:px-8 md:px-12 lg:px-16 lg:py-28"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-14 lg:gap-18">
        {/* Heading */}
        <div className="flex max-w-[680px] flex-col items-center gap-3.5 text-center">
          <p className="type-overline text-ink-brand">THE STORY</p>
          <h2
            id="story-heading"
            className="text-[36px] font-extrabold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[46px] lg:text-[56px] lg:leading-[62px]"
          >
            A day at Ama Provisions
          </h2>
          <p className="text-[16px] leading-6 text-ink-secondary">
            One bag of rice on credit. Watch what happens when the book is on a
            phone.
          </p>
        </div>

        {/* 5-chapter vertical story timeline */}
        <div
          data-gsap="story-timeline"
          className="relative flex w-full flex-col gap-14 lg:gap-0"
        >
          {/* Continuous scroll-scrubbed center track on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-16 left-1/2 top-5 hidden w-[2px] -translate-x-1/2 bg-line-strong/35 lg:block"
          >
            <div
              data-gsap="story-progress"
              className="h-full w-full origin-top bg-brand will-change-transform"
            />
          </div>

          {/* Chapter 1 */}
          <div
            data-gsap="story-chapter"
            className="grid items-start gap-6 lg:grid-cols-[1fr_40px_1fr] lg:gap-10"
          >
            <div data-gsap="story-media" className="lg:pb-20">
              <div className="overflow-hidden rounded-[28px] bg-subtle shadow-md">
                <img
                  data-gsap="parallax-img"
                  src="/images/landing/story-morning.png"
                  alt="Ama at her provisions shop counter greeting Kofi in the morning"
                  className="h-[260px] w-full object-cover will-change-transform sm:h-[340px]"
                  loading="lazy"
                />
              </div>
            </div>
            <TimelineMarker />
            <div
              data-gsap="story-text"
              className="flex flex-col items-start gap-4 lg:pb-20 lg:pt-2"
            >
              <TimeBadge label="MONDAY · 7:30 AM" />
              <h3 className="type-h1 text-ink">
                Kofi needs rice. He’ll pay on Friday.
              </h3>
              <p className="text-[16px] leading-6 text-ink-secondary">
                Ama trusts him. She always has. But her paper book already holds
                23 names, and some go back to October.
              </p>
            </div>
          </div>

          {/* Chapter 2 */}
          <div
            data-gsap="story-chapter"
            className="grid items-start gap-6 lg:grid-cols-[1fr_40px_1fr] lg:gap-10"
          >
            <div
              data-gsap="story-text"
              className="order-2 flex flex-col items-start gap-4 lg:order-1 lg:pb-20 lg:pt-2"
            >
              <TimeBadge label="MONDAY · 7:30 AM, 3 SECONDS LATER" />
              <h3 className="type-h1 text-ink">Written in three taps.</h3>
              <p className="text-[16px] leading-6 text-ink-secondary">
                The amount, Rice ×2, Save. Ka Book adds it to Kofi’s book and
                does the maths for her.
              </p>
            </div>
            <div className="order-1 hidden lg:order-2 lg:flex lg:self-stretch">
              <TimelineMarker />
            </div>
            <div
              data-gsap="story-media"
              className="order-1 flex justify-center lg:order-3 lg:pb-20"
            >
              <AddCreditPhoneMockup />
            </div>
          </div>

          {/* Chapter 3 */}
          <div
            data-gsap="story-chapter"
            className="grid items-start gap-6 lg:grid-cols-[1fr_40px_1fr] lg:gap-10"
          >
            <div
              data-gsap="story-media"
              className="flex justify-center lg:pb-20"
            >
              <SmsLockScreen
                time="7:31"
                date="Monday 25 November"
                message="You took Rice x2 (GHS 50.00). You now owe GHS 170.00. See your book: kabook.app/ama-provisions"
              />
            </div>
            <TimelineMarker />
            <div
              data-gsap="story-text"
              className="flex flex-col items-start gap-4 lg:pb-20 lg:pt-2"
            >
              <TimeBadge label="MONDAY · 7:31 AM" />
              <h3 className="type-h1 text-ink">
                Kofi gets a receipt. No arguments later.
              </h3>
              <p className="text-[16px] leading-6 text-ink-secondary">
                Every credit sends an SMS with what was taken and the new total.
                Both of them see the same book.
              </p>
            </div>
          </div>

          {/* Chapter 4 */}
          <div
            data-gsap="story-chapter"
            className="grid items-start gap-6 lg:grid-cols-[1fr_40px_1fr] lg:gap-10"
          >
            <div
              data-gsap="story-text"
              className="order-2 flex flex-col items-start gap-4 lg:order-1 lg:pb-20 lg:pt-2"
            >
              <TimeBadge label="FRIDAY · 9:00 AM" />
              <h3 className="type-h1 text-ink">
                The reminder asks, so Ama doesn’t have to.
              </h3>
              <p className="text-[16px] leading-6 text-ink-secondary">
                A polite SMS goes out on the day Kofi promised. Ama keeps her
                friendship, and her money.
              </p>
            </div>
            <div className="order-1 hidden lg:order-2 lg:flex lg:self-stretch">
              <TimelineMarker />
            </div>
            <div
              data-gsap="story-media"
              className="order-1 flex flex-col items-center gap-4 lg:order-3 lg:pb-20"
            >
              <SmsLockScreen
                time="9:00"
                date="Friday 29 November"
                message="Hello Kofi, this is Ama Provisions. GHS 170.00 is due today. Pay by MoMo here: kabook.app/ama-provisions. Thank you!"
              />
              <p
                data-gsap="hand-note"
                className="font-hand rotate-2 text-[28px] font-bold text-warning"
              >
                Ama didn’t have to ask!
              </p>
            </div>
          </div>

          {/* Chapter 5 */}
          <div
            data-gsap="story-chapter"
            className="grid items-start gap-6 lg:grid-cols-[1fr_40px_1fr] lg:gap-10"
          >
            <div data-gsap="story-media" className="relative pb-6 lg:pb-10">
              <div className="overflow-hidden rounded-[28px] bg-subtle shadow-md">
                <img
                  data-gsap="parallax-img"
                  src="/images/landing/story-paid.png"
                  alt="Kofi paying his shop balance comfortably from his phone via Mobile Money"
                  className="h-[260px] w-full object-cover will-change-transform sm:h-[340px]"
                  loading="lazy"
                />
              </div>
              {/* Floating MoMo received toast */}
              <div
                data-gsap="story-toast"
                className="relative -mt-8 mx-4 flex items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5 shadow-lg will-change-transform sm:mx-6"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-ink-brand">
                  <Icon name="check" size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">
                    GH₵ 170.00 received by MoMo
                  </p>
                  <p className="text-[13px] font-medium text-success">
                    Kofi’s book is clear
                  </p>
                </div>
              </div>
            </div>
            <TimelineMarker />
            <div
              data-gsap="story-text"
              className="flex flex-col items-start gap-4 lg:pt-2"
            >
              <TimeBadge label="FRIDAY · 6:12 PM" />
              <h3 className="type-h1 text-ink">Kofi pays from his porch.</h3>
              <p className="text-[16px] leading-6 text-ink-secondary">
                Two taps on his phone and a MoMo PIN. Ama’s book updates by
                itself, and the money is hers.
              </p>
            </div>
          </div>
        </div>

        {/* Handwritten payoff */}
        <p
          data-gsap="hand-note"
          className="font-hand pt-2 text-center text-[32px] font-bold leading-snug text-ink-brand sm:text-[42px]"
        >
          Ama got paid. Kofi kept his dignity. Nobody lost a page.
        </p>
      </div>
    </section>
  );
}
