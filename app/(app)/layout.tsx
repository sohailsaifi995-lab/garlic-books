import Nav from '@/components/Nav';
import SetupNeeded from '@/components/SetupNeeded';
import { dbUrl } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  if (!dbUrl()) return <SetupNeeded />;
  return (
    <>
      <Nav />
      <main className="md:pl-60 pb-28 md:pb-10">
        <div className="max-w-5xl mx-auto px-4 pt-5 md:pt-8">{children}</div>
      </main>
    </>
  );
}
