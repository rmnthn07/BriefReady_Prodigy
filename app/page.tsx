import type { Metadata } from 'next';
import WinterPromptScene from '@/components/snow/WinterPromptScene';

export const metadata: Metadata = {
  title: 'BriefReady · Winter Edition',
  description: 'Interactive winter snow scene around an AI prompt box.',
};

export default function HomePage() {
  return <WinterPromptScene />;
}
