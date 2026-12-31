import type { Metadata } from 'next';
import PromptHome from '@/components/PromptHome';

export const metadata: Metadata = {
  title: 'BriefReady',
  description: 'Turn messy client messages into clear, approved project scope.',
};

export default function HomePage() {
  return <PromptHome />;
}
