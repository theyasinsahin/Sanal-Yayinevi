import React from 'react';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import Leaderboard from '../../components/Score/Leaderboard';
import './LeaderboardPage.css';

export default function LeaderboardPage() {
  return <MainLayout><div className="leaderboard-page"><Container maxWidth="2xl"><Leaderboard /></Container></div></MainLayout>;
}
