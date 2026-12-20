import React from 'react';
import { PageHeading } from '../../../components/common/UI.jsx';
import { CentralDailyCount } from './CentralDailyCount.jsx';

export default function DailyCount() {
  return <>
    <PageHeading title="Daily stock count" subtitle="Verify central kitchen stock and carry it forward."/>
    <CentralDailyCount/>
  </>;
}
