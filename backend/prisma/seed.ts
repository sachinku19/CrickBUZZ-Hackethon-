import bcrypt from 'bcryptjs';
import { MatchFormat, MatchStatus, PlayerRole, PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

type SeedPlayer = { name: string; role: PlayerRole; jerseyNumber: number };

const TEAM_ROSTERS: Array<{ code: string; name: string; players: SeedPlayer[] }> = [
  {
    code: 'IND',
    name: 'India',
    players: [
      { name: 'Rohit Sharma', role: PlayerRole.batter, jerseyNumber: 45 },
      { name: 'Yashasvi Jaiswal', role: PlayerRole.batter, jerseyNumber: 64 },
      { name: 'Virat Kohli', role: PlayerRole.batter, jerseyNumber: 18 },
      { name: 'Suryakumar Yadav', role: PlayerRole.batter, jerseyNumber: 63 },
      { name: 'Rishabh Pant', role: PlayerRole.wicket_keeper, jerseyNumber: 17 },
      { name: 'Hardik Pandya', role: PlayerRole.all_rounder, jerseyNumber: 33 },
      { name: 'Ravindra Jadeja', role: PlayerRole.all_rounder, jerseyNumber: 8 },
      { name: 'Axar Patel', role: PlayerRole.all_rounder, jerseyNumber: 20 },
      { name: 'Jasprit Bumrah', role: PlayerRole.bowler, jerseyNumber: 93 },
      { name: 'Arshdeep Singh', role: PlayerRole.bowler, jerseyNumber: 2 },
      { name: 'Kuldeep Yadav', role: PlayerRole.bowler, jerseyNumber: 23 },
    ],
  },
  {
    code: 'AUS',
    name: 'Australia',
    players: [
      { name: 'Travis Head', role: PlayerRole.batter, jerseyNumber: 62 },
      { name: 'David Warner', role: PlayerRole.batter, jerseyNumber: 31 },
      { name: 'Mitchell Marsh', role: PlayerRole.all_rounder, jerseyNumber: 8 },
      { name: 'Glenn Maxwell', role: PlayerRole.all_rounder, jerseyNumber: 32 },
      { name: 'Marcus Stoinis', role: PlayerRole.all_rounder, jerseyNumber: 17 },
      { name: 'Josh Inglis', role: PlayerRole.wicket_keeper, jerseyNumber: 48 },
      { name: 'Tim David', role: PlayerRole.batter, jerseyNumber: 85 },
      { name: 'Pat Cummins', role: PlayerRole.bowler, jerseyNumber: 30 },
      { name: 'Mitchell Starc', role: PlayerRole.bowler, jerseyNumber: 56 },
      { name: 'Adam Zampa', role: PlayerRole.bowler, jerseyNumber: 88 },
      { name: 'Josh Hazlewood', role: PlayerRole.bowler, jerseyNumber: 38 },
    ],
  },
  {
    code: 'ENG',
    name: 'England',
    players: [
      { name: 'Jos Buttler', role: PlayerRole.wicket_keeper, jerseyNumber: 63 },
      { name: 'Phil Salt', role: PlayerRole.batter, jerseyNumber: 61 },
      { name: 'Will Jacks', role: PlayerRole.all_rounder, jerseyNumber: 8 },
      { name: 'Harry Brook', role: PlayerRole.batter, jerseyNumber: 88 },
      { name: 'Jonny Bairstow', role: PlayerRole.batter, jerseyNumber: 51 },
      { name: 'Liam Livingstone', role: PlayerRole.all_rounder, jerseyNumber: 23 },
      { name: 'Sam Curran', role: PlayerRole.all_rounder, jerseyNumber: 58 },
      { name: 'Moeen Ali', role: PlayerRole.all_rounder, jerseyNumber: 18 },
      { name: 'Jofra Archer', role: PlayerRole.bowler, jerseyNumber: 22 },
      { name: 'Adil Rashid', role: PlayerRole.bowler, jerseyNumber: 95 },
      { name: 'Mark Wood', role: PlayerRole.bowler, jerseyNumber: 33 },
    ],
  },
  {
    code: 'SA',
    name: 'South Africa',
    players: [
      { name: 'Quinton de Kock', role: PlayerRole.wicket_keeper, jerseyNumber: 12 },
      { name: 'Reeza Hendricks', role: PlayerRole.batter, jerseyNumber: 17 },
      { name: 'Aiden Markram', role: PlayerRole.all_rounder, jerseyNumber: 4 },
      { name: 'Heinrich Klaasen', role: PlayerRole.wicket_keeper, jerseyNumber: 45 },
      { name: 'David Miller', role: PlayerRole.batter, jerseyNumber: 10 },
      { name: 'Tristan Stubbs', role: PlayerRole.batter, jerseyNumber: 30 },
      { name: 'Marco Jansen', role: PlayerRole.all_rounder, jerseyNumber: 70 },
      { name: 'Keshav Maharaj', role: PlayerRole.bowler, jerseyNumber: 16 },
      { name: 'Kagiso Rabada', role: PlayerRole.bowler, jerseyNumber: 25 },
      { name: 'Anrich Nortje', role: PlayerRole.bowler, jerseyNumber: 20 },
      { name: 'Tabraiz Shamsi', role: PlayerRole.bowler, jerseyNumber: 90 },
    ],
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    players: [
      { name: 'Devon Conway', role: PlayerRole.wicket_keeper, jerseyNumber: 88 },
      { name: 'Finn Allen', role: PlayerRole.batter, jerseyNumber: 16 },
      { name: 'Kane Williamson', role: PlayerRole.batter, jerseyNumber: 22 },
      { name: 'Rachin Ravindra', role: PlayerRole.all_rounder, jerseyNumber: 8 },
      { name: 'Daryl Mitchell', role: PlayerRole.all_rounder, jerseyNumber: 75 },
      { name: 'Glenn Phillips', role: PlayerRole.all_rounder, jerseyNumber: 23 },
      { name: 'Mitchell Santner', role: PlayerRole.all_rounder, jerseyNumber: 74 },
      { name: 'Matt Henry', role: PlayerRole.bowler, jerseyNumber: 21 },
      { name: 'Trent Boult', role: PlayerRole.bowler, jerseyNumber: 18 },
      { name: 'Lockie Ferguson', role: PlayerRole.bowler, jerseyNumber: 69 },
      { name: 'Tim Southee', role: PlayerRole.bowler, jerseyNumber: 38 },
    ],
  },
  {
    code: 'PAK',
    name: 'Pakistan',
    players: [
      { name: 'Mohammad Rizwan', role: PlayerRole.wicket_keeper, jerseyNumber: 16 },
      { name: 'Babar Azam', role: PlayerRole.batter, jerseyNumber: 56 },
      { name: 'Fakhar Zaman', role: PlayerRole.batter, jerseyNumber: 39 },
      { name: 'Saim Ayub', role: PlayerRole.all_rounder, jerseyNumber: 63 },
      { name: 'Iftikhar Ahmed', role: PlayerRole.all_rounder, jerseyNumber: 95 },
      { name: 'Shadab Khan', role: PlayerRole.all_rounder, jerseyNumber: 7 },
      { name: 'Imad Wasim', role: PlayerRole.all_rounder, jerseyNumber: 9 },
      { name: 'Shaheen Afridi', role: PlayerRole.bowler, jerseyNumber: 10 },
      { name: 'Naseem Shah', role: PlayerRole.bowler, jerseyNumber: 71 },
      { name: 'Haris Rauf', role: PlayerRole.bowler, jerseyNumber: 97 },
      { name: 'Mohammad Amir', role: PlayerRole.bowler, jerseyNumber: 5 },
    ],
  },
];

async function upsertTeamWithPlayers(code: string, name: string, players: SeedPlayer[]) {
  const team = await prisma.team.upsert({
    where: { code },
    update: { name },
    create: { code, name },
  });

  for (const player of players) {
    await prisma.player.upsert({
      where: {
        teamId_name: {
          teamId: team.id,
          name: player.name,
        },
      },
      update: {
        role: player.role,
        jerseyNumber: player.jerseyNumber,
      },
      create: {
        teamId: team.id,
        name: player.name,
        role: player.role,
        jerseyNumber: player.jerseyNumber,
      },
    });
  }

  return team;
}

async function main() {
  const teamIds = new Map<string, number>();

  for (const roster of TEAM_ROSTERS) {
    const team = await upsertTeamWithPlayers(roster.code, roster.name, roster.players);
    teamIds.set(roster.code, team.id);
  }

  const getId = (code: string) => {
    const id = teamIds.get(code);
    if (!id) throw new Error(`Missing team ID for ${code}`);
    return id;
  };

  // Multiple matches across formats & statuses for the Cricbuzz-style Matches Hub.
  const matchConfigs: Array<{
    id: string;
    title: string;
    format: MatchFormat;
    oversPerInnings: number;
    status: MatchStatus;
    isDemo: boolean;
    teamACode: string;
    teamBCode: string;
  }> = [
    {
      id: 'demo',
      title: 'India vs Australia — Live Demo',
      format: MatchFormat.T20,
      oversPerInnings: 20,
      status: MatchStatus.live,
      isDemo: true,
      teamACode: 'IND',
      teamBCode: 'AUS',
    },
    {
      id: 'eng-sa-t20',
      title: 'England vs South Africa — 2nd T20I',
      format: MatchFormat.T20,
      oversPerInnings: 20,
      status: MatchStatus.upcoming,
      isDemo: false,
      teamACode: 'ENG',
      teamBCode: 'SA',
    },
    {
      id: 'nz-pak-odi',
      title: 'New Zealand vs Pakistan — 1st ODI',
      format: MatchFormat.ODI,
      oversPerInnings: 50,
      status: MatchStatus.upcoming,
      isDemo: false,
      teamACode: 'NZ',
      teamBCode: 'PAK',
    },
    {
      id: 'ind-eng-t20',
      title: 'India vs England — Champions Clash',
      format: MatchFormat.T20,
      oversPerInnings: 20,
      status: MatchStatus.upcoming,
      isDemo: false,
      teamACode: 'IND',
      teamBCode: 'ENG',
    },
  ];

  for (const m of matchConfigs) {
    const teamAId = getId(m.teamACode);
    const teamBId = getId(m.teamBCode);

    await prisma.match.upsert({
      where: { id: m.id },
      update: {
        title: m.title,
        format: m.format,
        oversPerInnings: m.oversPerInnings,
        teamAId,
        teamBId,
        innings1BattingTeamId: teamAId,
        innings2BattingTeamId: teamBId,
        isDemo: m.isDemo,
      },
      create: {
        id: m.id,
        title: m.title,
        format: m.format,
        oversPerInnings: m.oversPerInnings,
        status: m.status,
        currentInnings: 1,
        lastSeq: 0,
        isDemo: m.isDemo,
        teamAId,
        teamBId,
        innings1BattingTeamId: teamAId,
        innings2BattingTeamId: teamBId,
      },
    });
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (adminEmail && adminPassword) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: UserRole.admin },
      create: {
        email: adminEmail,
        passwordHash,
        name: 'Krikbuzz Admin',
        role: UserRole.admin,
      },
    });
    console.log(`Seeded admin user: ${adminEmail}`);
  } else {
    console.log('Skipped admin user seed (set SEED_ADMIN_EMAIL & SEED_ADMIN_PASSWORD in .env to enable).');
  }

  console.log(
    `Seed complete: ${TEAM_ROSTERS.length} teams (${TEAM_ROSTERS.length * 11} players), ${matchConfigs.length} matches ready.`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
