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

const TEAM_FLAG_URLS: Record<string, string> = {
  IND: 'https://flagcdn.com/w160/in.png',
  AUS: 'https://flagcdn.com/w160/au.png',
  ENG: 'https://flagcdn.com/w160/gb-eng.png',
  SA: 'https://flagcdn.com/w160/za.png',
  NZ: 'https://flagcdn.com/w160/nz.png',
  PAK: 'https://flagcdn.com/w160/pk.png',
};

const PLAYER_IMAGE_URLS: Record<string, string> = {
  'Rohit Sharma': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Prime_Minister_Of_Bharat_Shri_Narendra_Damodardas_Modi_with_Shri_Rohit_Gurunath_Sharma_%28Cropped%29.jpg/500px-Prime_Minister_Of_Bharat_Shri_Narendra_Damodardas_Modi_with_Shri_Rohit_Gurunath_Sharma_%28Cropped%29.jpg',
  'Yashasvi Jaiswal': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Yashasvi_Jaiswal_in_PMO_New_Delhi.jpg/500px-Yashasvi_Jaiswal_in_PMO_New_Delhi.jpg',
  'Virat Kohli': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Virat_Kohli_during_the_India_vs_Aus_4th_Test_match_at_Narendra_Modi_Stadium_on_09_March_2023.jpg/500px-Virat_Kohli_during_the_India_vs_Aus_4th_Test_match_at_Narendra_Modi_Stadium_on_09_March_2023.jpg',
  'Suryakumar Yadav': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Suryakumar_Yadav_in_PMO_New_Delhi.jpg/500px-Suryakumar_Yadav_in_PMO_New_Delhi.jpg',
  'Rishabh Pant': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Rishabh_Pant.jpg/500px-Rishabh_Pant.jpg',
  'Hardik Pandya': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Hardik_Pandya_in_PMO_New_Delhi.jpg/500px-Hardik_Pandya_in_PMO_New_Delhi.jpg',
  'Ravindra Jadeja': 'https://upload.wikimedia.org/wikipedia/commons/2/2c/PM_Shri_Narendra_Modi_with_Ravindra_Jadeja_%28Cropped%29.jpg',
  'Axar Patel': 'https://upload.wikimedia.org/wikipedia/commons/a/ad/Axar_Patel_in_PMO_New_Delhi.jpg',
  'Jasprit Bumrah': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/Jasprit_Bumrah_in_PMO_New_Delhi.jpg/500px-Jasprit_Bumrah_in_PMO_New_Delhi.jpg',
  'Arshdeep Singh': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Prime_Minister_Of_Bharat_Shri_Narendra_Damodardas_Modi_with_Arshdeep_Singh_Family_%28Cropped%29.jpg/500px-Prime_Minister_Of_Bharat_Shri_Narendra_Damodardas_Modi_with_Arshdeep_Singh_Family_%28Cropped%29.jpg',
  'Kuldeep Yadav': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Kuldeep_Yadav_in_PMO_New_Delhi.jpg/500px-Kuldeep_Yadav_in_PMO_New_Delhi.jpg',
  'Travis Head': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/RSA_vs_AUS_Day_3-Travis_Head-1.jpg/500px-RSA_vs_AUS_Day_3-Travis_Head-1.jpg',
  'David Warner': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/DAVID_WARNER_%2811704782453%29.jpg/500px-DAVID_WARNER_%2811704782453%29.jpg',
  'Mitchell Marsh': 'https://upload.wikimedia.org/wikipedia/commons/7/73/Mitchell_Marsh.jpg',
  'Glenn Maxwell': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Glen_Maxwell_2026_%28cropped%29.jpg/500px-Glen_Maxwell_2026_%28cropped%29.jpg',
  'Marcus Stoinis': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/2018.01.21.15.22.25-Stoinis_%2839081521620%29.jpg/500px-2018.01.21.15.22.25-Stoinis_%2839081521620%29.jpg',
  'Josh Inglis': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/RSA_vs_AUS_Day_3-Josh_Inglis_04.jpg/500px-RSA_vs_AUS_Day_3-Josh_Inglis_04.jpg',
  'Pat Cummins': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/RSA_vs_AUS_Day_1-47_%28cropped%29.jpg/500px-RSA_vs_AUS_Day_1-47_%28cropped%29.jpg',
  'Mitchell Starc': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/RSA_vs_AUS_Day_1_-_Mitchel_Starch_-2.jpg/500px-RSA_vs_AUS_Day_1_-_Mitchel_Starch_-2.jpg',
  'Adam Zampa': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Adam_Zampa_2023.jpg/500px-Adam_Zampa_2023.jpg',
  'Josh Hazlewood': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/90/RSA_vs_AUS_Day_1_-_Josh_Hazlewood-1_%28cropped%29.jpg/500px-RSA_vs_AUS_Day_1_-_Josh_Hazlewood-1_%28cropped%29.jpg',
  'Jos Buttler': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Jos_Buttler_in_2023.jpg/500px-Jos_Buttler_in_2023.jpg',
  'Phil Salt': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/2_02_Phil_Salt.jpg/500px-2_02_Phil_Salt.jpg',
  'Will Jacks': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/4_20_Will_Jacks.jpg/500px-4_20_Will_Jacks.jpg',
  'Harry Brook': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/Harry_Brook_County_cricket_cropped.jpg/500px-Harry_Brook_County_cricket_cropped.jpg',
  'Jonny Bairstow': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/2_05_Bairstow_out.jpg/500px-2_05_Bairstow_out.jpg',
  'Sam Curran': 'https://upload.wikimedia.org/wikipedia/commons/1/1b/The_Prime_Minister_welcomes_the_World_Cup_winning_cricketers_%2852764650104%29_-_Sam_Curran_%28cropped%29.jpg',
  'Moeen Ali': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/2018.01.06.17.47.32-Moeen_Ali_%2838876905344%29_%28cropped%29.jpg/500px-2018.01.06.17.47.32-Moeen_Ali_%2838876905344%29_%28cropped%29.jpg',
  'Jofra Archer': 'https://upload.wikimedia.org/wikipedia/commons/d/de/Jofra_Archer_%283%29.jpg',
  'Adil Rashid': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/1_13_Adil_Rashid_%28cropped%29.jpg/500px-1_13_Adil_Rashid_%28cropped%29.jpg',
  'Mark Wood': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/Mark_wood_bowling_boxing_day_test.jpg/500px-Mark_wood_bowling_boxing_day_test.jpg',
  'Quinton de Kock': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/QUINTON_DE_KOCK_%2815681398316%29.jpg/500px-QUINTON_DE_KOCK_%2815681398316%29.jpg',
  'Reeza Hendricks': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/37/REEZA_HENDRICKS_%2815519916117%29.jpg/500px-REEZA_HENDRICKS_%2815519916117%29.jpg',
  'Aiden Markram': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Aiden_Markram_interview_after_WTC_final_2025_%28cropped%29.png/500px-Aiden_Markram_interview_after_WTC_final_2025_%28cropped%29.png',
  'David Miller': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/David_Miller_2025_interview_%28cropped%29.png/500px-David_Miller_2025_interview_%28cropped%29.png',
  'Marco Jansen': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/RSA_vs_AUS_Day_2_-_Marco_Jansen.jpg/500px-RSA_vs_AUS_Day_2_-_Marco_Jansen.jpg',
  'Keshav Maharaj': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/New_face_6-_Keshav_Maharaj.jpg/500px-New_face_6-_Keshav_Maharaj.jpg',
  'Kagiso Rabada': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/RSA_vs_AUS_Day_2_-_Kagiso_Rabada.jpg/500px-RSA_vs_AUS_Day_2_-_Kagiso_Rabada.jpg',
  'Kane Williamson': 'https://upload.wikimedia.org/wikipedia/commons/2/2a/Kane_Williamson_in_2019.jpg',
  'Rachin Ravindra': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Rachin_Ravindra.jpg/500px-Rachin_Ravindra.jpg',
  'Glenn Phillips': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Glenn_Phillips.jpg/500px-Glenn_Phillips.jpg',
  'Matt Henry': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/Matt_Henry_%28second_photo%29.jpg/500px-Matt_Henry_%28second_photo%29.jpg',
  'Trent Boult': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/2018.02.03.22.23.14-AUSvNZL_T20_AUS_innings%2C_SCG_%2839533156665%29.jpg/500px-2018.02.03.22.23.14-AUSvNZL_T20_AUS_innings%2C_SCG_%2839533156665%29.jpg',
  'Lockie Ferguson': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Lockie_Ferguson.jpg/500px-Lockie_Ferguson.jpg',
  'Tim Southee': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Tim_Southee_ONZM_%28cropped%29.jpg/500px-Tim_Southee_ONZM_%28cropped%29.jpg',
  'Mohammad Rizwan': 'https://upload.wikimedia.org/wikipedia/commons/a/af/M_Rizwan.jpg',
  'Babar Azam': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Babar_azam_2023.jpg/500px-Babar_azam_2023.jpg',
  'Fakhar Zaman': 'https://upload.wikimedia.org/wikipedia/commons/f/f9/Fakhar_Zaman%2C_Pakistan_vs_Sri_Lanka%2C_1st_ODI%2C_2017.jpg',
  'Shadab Khan': 'https://upload.wikimedia.org/wikipedia/commons/b/ba/Shadab_Khan.png',
  'Imad Wasim': 'https://upload.wikimedia.org/wikipedia/commons/b/b7/Imad_Wasim_1.jpg',
  'Shaheen Afridi': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Shaheen_Shah_Afridi_vs_Sri_Lanka_2023_second_Test_%28cropped_1%29.jpg/500px-Shaheen_Shah_Afridi_vs_Sri_Lanka_2023_second_Test_%28cropped_1%29.jpg',
  'Naseem Shah': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Naseem_Shah%2C_Sri_Lanka_vs_Pakistan_-_2nd_TEST_Match_-_SSC%2C_Colombo_%28cropped%29.jpg/500px-Naseem_Shah%2C_Sri_Lanka_vs_Pakistan_-_2nd_TEST_Match_-_SSC%2C_Colombo_%28cropped%29.jpg',
  'Haris Rauf': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/1_53_Haris_Rauf.jpg/500px-1_53_Haris_Rauf.jpg',
  'Mohammad Amir': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/5_Amir.jpg/500px-5_Amir.jpg',
};

async function upsertTeamWithPlayers(code: string, name: string, players: SeedPlayer[]) {
  const defaultFlagUrl = TEAM_FLAG_URLS[code] ?? null;
  const team = await prisma.team.upsert({
    where: { code },
    update: { name },
    create: { code, name, logoUrl: defaultFlagUrl },
  });

  if (!team.logoUrl && defaultFlagUrl) {
    await prisma.team.update({
      where: { id: team.id },
      data: { logoUrl: defaultFlagUrl },
    });
  }

  for (const player of players) {
    const defaultImageUrl = PLAYER_IMAGE_URLS[player.name] ?? null;
    const upserted = await prisma.player.upsert({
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
        imageUrl: defaultImageUrl,
      },
    });

    if (!upserted.imageUrl && defaultImageUrl) {
      await prisma.player.update({
        where: { id: upserted.id },
        data: { imageUrl: defaultImageUrl },
      });
    }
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
    {
      id: 'ind-pak-t20',
      title: 'India vs Pakistan — Asia Rivalry',
      format: MatchFormat.T20,
      oversPerInnings: 20,
      status: MatchStatus.upcoming,
      isDemo: false,
      teamACode: 'IND',
      teamBCode: 'PAK',
    },
    {
      id: 'aus-sa-odi',
      title: 'Australia vs South Africa — 3rd ODI',
      format: MatchFormat.ODI,
      oversPerInnings: 50,
      status: MatchStatus.upcoming,
      isDemo: false,
      teamACode: 'AUS',
      teamBCode: 'SA',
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
