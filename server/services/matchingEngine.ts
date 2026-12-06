import { env } from '../config/env.ts';
import type {
  FounderRecord,
  MatchResult,
  StartupRecord,
  UserPreferences,
  UserProfile,
} from '../types.ts';

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function collectUserTechTokens(profile: UserProfile): Map<string, string> {
  const tokenMap = new Map<string, string>();
  const add = (items: string[]) => {
    for (const item of items) {
      const trimmed = item.trim();
      if (trimmed) tokenMap.set(normalizeToken(trimmed), trimmed);
    }
  };
  add(profile.skills);
  add(profile.programmingLanguages);
  add(profile.frameworks);
  add(profile.databases);
  for (const project of profile.projects) {
    add(project.technologies);
  }
  return tokenMap;
}

export function calculateStartupMatch(
  profile: UserProfile,
  preferences: UserPreferences,
  startup: StartupRecord,
  founder?: FounderRecord,
): MatchResult {
  const weights = env.matchWeights;
  const userTechMap = collectUserTechTokens(profile);
  const startupTechs = startup.technologies.map((t) => t.trim()).filter(Boolean);
  const missingFieldNotes: string[] = [];

  // 1. Technical skills match (0..100 raw factor)
  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const tech of startupTechs) {
    const key = normalizeToken(tech);
    const hasExact = userTechMap.has(key);
    const hasPartial =
      !hasExact &&
      Array.from(userTechMap.keys()).some((u) => u.includes(key) || key.includes(u));
    if (hasExact || hasPartial) {
      matchingSkills.push(tech);
    } else {
      missingSkills.push(tech);
    }
  }

  let skillScore = 0;
  if (userTechMap.size === 0) {
    skillScore = 0;
    missingFieldNotes.push(
      `Skills score is unavailable (0%) because your profile does not list technical skills or project technologies yet.`,
    );
  } else if (startupTechs.length === 0) {
    skillScore = 50;
    missingFieldNotes.push(
      `Skills score is neutral (50%) because ${startup.name} does not list stack technologies yet.`,
    );
  } else {
    const coverage = matchingSkills.length / startupTechs.length;
    skillScore = clampScore(coverage * 100);
  }

  // 2. Industry match (0..100 raw factor)
  const desiredIndustries = [
    ...preferences.preferredIndustries,
    ...profile.careerInterests,
  ]
    .map(normalizeToken)
    .filter(Boolean);
  const startupIndustry = normalizeToken(startup.industry);

  let industryScore = 0;
  if (desiredIndustries.length === 0) {
    industryScore = 50;
    missingFieldNotes.push(
      'Industry score is neutral (50%) because no industry preference or career interest was provided.',
    );
  } else if (desiredIndustries.includes(startupIndustry)) {
    industryScore = 100;
  } else if (
    desiredIndustries.some(
      (ind) => startupIndustry.includes(ind) || ind.includes(startupIndustry),
    )
  ) {
    industryScore = 75;
  } else if (
    (startupIndustry.includes('ai') && desiredIndustries.some((d) => d.includes('ai'))) ||
    (startupIndustry.includes('saas') && desiredIndustries.some((d) => d.includes('developer')))
  ) {
    industryScore = 60;
  }

  // 3. Location & Work-Mode match (0..100 raw factor)
  const desiredLocations = preferences.preferredLocations.map(normalizeToken).filter(Boolean);
  const startupLoc = normalizeToken(startup.location);
  const workMode = preferences.workMode || 'Any';
  const cityMatch =
    desiredLocations.length > 0 &&
    desiredLocations.some((loc) => startupLoc.includes(loc) || loc.includes(startupLoc));
  const startupMentionsRemote = /\bremote\b/i.test(
    `${startup.location} ${startup.description} ${startup.hiringRoles.join(' ')}`,
  );
  const startupMentionsHybrid = /\bhybrid\b/i.test(
    `${startup.location} ${startup.description}`,
  );

  let locationScore = 0;
  if (workMode === 'Remote') {
    if (cityMatch) {
      locationScore = 100;
    } else if (startupMentionsRemote) {
      locationScore = 85;
    } else {
      locationScore = 65;
    }
  } else if (workMode === 'Hybrid') {
    if (desiredLocations.length === 0) {
      locationScore = 50;
      missingFieldNotes.push(
        'Location score is neutral (50%) because Hybrid work mode is selected without a preferred city.',
      );
    } else if (cityMatch) {
      locationScore = 100;
    } else if (startupMentionsHybrid || desiredLocations.includes('remote')) {
      locationScore = 55;
    } else {
      locationScore = 35;
    }
  } else if (workMode === 'Onsite') {
    if (desiredLocations.length === 0) {
      locationScore = 50;
      missingFieldNotes.push(
        'Location score is neutral (50%) because Onsite work mode is selected without a preferred city.',
      );
    } else if (cityMatch) {
      locationScore = 100;
    } else {
      locationScore = 15;
    }
  } else {
    // workMode === 'Any'
    if (desiredLocations.length === 0) {
      locationScore = 50;
      missingFieldNotes.push(
        'Location score is neutral (50%) because no preferred location was provided.',
      );
    } else if (cityMatch) {
      locationScore = 100;
    } else if (desiredLocations.includes('remote') || desiredLocations.includes('any')) {
      locationScore = 65;
    } else {
      locationScore = 25;
    }
  }

  // 4. Role compatibility (0..100 raw factor)
  const desiredRoles = preferences.preferredRoles.map(normalizeToken).filter(Boolean);
  const hiringRoles = startup.hiringRoles.map(normalizeToken).filter(Boolean);
  let roleScore = 0;
  const matchedRoles: string[] = [];

  if (desiredRoles.length === 0) {
    roleScore = 50;
    missingFieldNotes.push(
      'Role score is neutral (50%) because no preferred role was selected in your preferences.',
    );
  } else if (hiringRoles.length === 0) {
    roleScore = 50;
    missingFieldNotes.push(
      `Role score is neutral (50%) because ${startup.name} does not list open engineering roles yet.`,
    );
  } else {
    for (const userRole of preferences.preferredRoles) {
      const ur = normalizeToken(userRole);
      const isMatch = hiringRoles.some(
        (hr) =>
          hr === ur ||
          (ur.includes('full-stack') && hr.includes('full-stack')) ||
          (ur.includes('frontend') && hr.includes('frontend')) ||
          (ur.includes('backend') && hr.includes('backend')) ||
          (ur.includes('genai') && hr.includes('genai')) ||
          (ur.includes('intern') && hr.includes('intern')),
      );
      if (isMatch) matchedRoles.push(userRole);
    }
    roleScore = matchedRoles.length > 0 ? 100 : 35;
  }

  // 5. Startup stage preference (0..100 raw factor)
  const desiredStages = preferences.startupStages.map(normalizeToken).filter(Boolean);
  const startupStage = normalizeToken(startup.startupStage);
  let stageScore = 0;
  if (desiredStages.length === 0) {
    stageScore = 50;
    missingFieldNotes.push(
      'Startup stage score is neutral (50%) because no startup-stage preference was selected.',
    );
  } else if (!startupStage) {
    stageScore = 50;
    missingFieldNotes.push(
      `Startup stage score is neutral (50%) because ${startup.name} has no stage recorded.`,
    );
  } else if (desiredStages.includes(startupStage)) {
    stageScore = 100;
  } else {
    stageScore = 30;
  }

  // Weighted total normalized to 0..100
  const totalWeight =
    weights.skills + weights.industry + weights.location + weights.role + weights.stage || 100;

  const overallScore = clampScore(
    (skillScore * weights.skills +
      industryScore * weights.industry +
      locationScore * weights.location +
      roleScore * weights.role +
      stageScore * weights.stage) /
      totalWeight,
  );

  // Build strictly grounded explanation and reasons
  const reasons: string[] = [];
  if (matchingSkills.length > 0) {
    reasons.push(
      `Your profile includes ${matchingSkills.slice(0, 4).join(', ')} used in ${startup.name}'s stack`,
    );
  } else if (userTechMap.size === 0) {
    reasons.push(
      `Add technical skills to your profile to measure stack compatibility with ${startup.name}`,
    );
  } else {
    reasons.push(
      `Limited direct stack overlap; ${startup.name} lists ${startupTechs.slice(0, 3).join(', ')}`,
    );
  }

  if (industryScore >= 75) {
    reasons.push(`Matches your target industry interest in ${startup.industry}`);
  }
  if (locationScore === 100) {
    reasons.push(
      workMode === 'Any'
        ? `Located in your preferred city (${startup.location})`
        : `Located in your preferred city (${startup.location}) matching your ${workMode} preference`,
    );
  } else if (workMode === 'Remote' && locationScore >= 65) {
    reasons.push(`Compatible with your Remote preference (${startup.location} hub)`);
  } else if (workMode === 'Onsite' && desiredLocations.length > 0 && !cityMatch) {
    reasons.push(`Outside your preferred Onsite city (${startup.location})`);
  } else if (workMode === 'Hybrid' && desiredLocations.length > 0 && !cityMatch) {
    reasons.push(`Outside your preferred Hybrid city (${startup.location})`);
  }

  if (matchedRoles.length > 0) {
    reasons.push(`Role compatibility for ${matchedRoles.slice(0, 2).join(' / ')}`);
  }
  if (stageScore === 100) {
    reasons.push(`Matches your ${startup.startupStage} stage preference`);
  }

  const founderContext = founder
    ? `${founder.name} (${founder.role}) at ${startup.name}`
    : startup.name;
  let explanation = '';
  if (matchingSkills.length > 0 && industryScore >= 75) {
    explanation = `Strong match with ${founderContext} because your ${matchingSkills.slice(0, 3).join(', ')} experience aligns with ${startup.name}'s ${startup.industry} focus.`;
  } else if (matchingSkills.length > 0) {
    explanation = `Matches ${founderContext} on shared technical stack (${matchingSkills.slice(0, 3).join(', ')}).`;
  } else if (industryScore >= 75 || locationScore === 100) {
    explanation = `Aligns with your ${industryScore >= 75 ? `${startup.industry} industry` : ''}${industryScore >= 75 && locationScore === 100 ? ' and ' : ''}${locationScore === 100 ? `${startup.location} location` : ''} preferences.`;
  } else if (missingFieldNotes.length > 0) {
    explanation = `Baseline match for ${founderContext} (${startup.industry}, ${startup.location}); ${missingFieldNotes.length} factor${missingFieldNotes.length === 1 ? ' uses' : 's use'} neutral/unavailable defaults due to incomplete profile preferences.`;
  } else {
    explanation = `Exploratory ${startup.industry} startup in ${startup.location}; review ${startup.technologies.slice(0, 3).join(', ')} stack requirements.`;
  }

  return {
    overallScore,
    factors: {
      skills: clampScore(skillScore),
      industry: clampScore(industryScore),
      location: clampScore(locationScore),
      role: clampScore(roleScore),
      stage: clampScore(stageScore),
    },
    weightsUsed: weights,
    matchingSkills,
    missingSkills,
    missingFieldNotes,
    explanation,
    reasons,
  };
}
