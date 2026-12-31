import { getCurrentBuilder } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Focused full-width layout for /projects/[id] and /projects/[id]/review.
 * Preserves the warm-grey canvas and rounded frame without rendering the sidebar.
 */
export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await getCurrentBuilder();

  return (
    <div className="relative z-10 min-h-dvh md:h-screen md:overflow-hidden">
      <div className="min-h-dvh rounded-none bg-frame-glass md:mx-3 md:mt-3 md:h-[calc(100vh-12px)] md:overflow-hidden md:rounded-t-[32px]">
        <div className="mx-auto flex h-full max-w-[1440px] flex-col px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 md:px-6 md:pb-5 md:pt-5">
          {children}
        </div>
      </div>
    </div>
  );
}
