'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import StudioAgentBuilder from '../../components/StudioAgentBuilder';

export default function EditStudioAgentPage() {
  const params = useParams<{ agentId: string }>();
  return <StudioAgentBuilder agentId={params?.agentId} />;
}
