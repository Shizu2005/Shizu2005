import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, "config.json");
const OUTPUT_PATH = path.join(__dirname, "data", "github.json");
const GRAPHQL_ENDPOINT = "https://api.github.com/graphql";

const USER_OVERVIEW_QUERY = `
query ($login: String!) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

const REPOS_PAGE_QUERY = `
query ($login: String!, $cursor: String) {
  user(login: $login) {
    repositories(
      first: 100
      after: $cursor
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      orderBy: { field: STARGAZERS, direction: DESC }
    ) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphqlRequest(token, query, variables) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "github-profile-readme-cards"
    },
    body: JSON.stringify({ query, variables })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${json.errors.map((e) => e.message).join("; ")}`);
  }

  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log("GITHUB_TOKEN is not set. Skipping GitHub GraphQL fetch (renderer will use sample data if profile/data/github.json is absent).");
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const username = config.username?.trim();
  if (!username) {
    throw new Error("profile/config.json is missing a valid 'username'.");
  }

  console.log(`Fetching GitHub data for @${username}...`);
  const overviewData = await graphqlRequest(token, USER_OVERVIEW_QUERY, { login: username });
  const user = overviewData?.user;
  if (!user) {
    throw new Error(`GitHub user '${username}' not found.`);
  }

  let stars = 0;
  const languageMap = new Map();
  let cursor = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const pageData = await graphqlRequest(token, REPOS_PAGE_QUERY, {
      login: username,
      cursor
    });
    const repos = pageData?.user?.repositories;
    if (!repos) break;

    for (const repo of repos.nodes ?? []) {
      stars += repo.stargazerCount ?? 0;
      for (const edge of repo.languages?.edges ?? []) {
        const name = edge.node?.name;
        const size = edge.size ?? 0;
        if (!name || size <= 0) continue;
        const prev = languageMap.get(name) ?? { name, size: 0, color: edge.node?.color ?? null };
        prev.size += size;
        if (!prev.color && edge.node?.color) prev.color = edge.node.color;
        languageMap.set(name, prev);
      }
    }

    hasNextPage = Boolean(repos.pageInfo?.hasNextPage);
    cursor = repos.pageInfo?.endCursor ?? null;
  }

  const languages = [...languageMap.values()].sort((a, b) => b.size - a.size);
  const cc = user.contributionsCollection;
  const commits =
    (cc?.totalCommitContributions ?? 0) + (cc?.restrictedContributionsCount ?? 0);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits,
      pullRequests: user.pullRequests?.totalCount ?? cc?.totalPullRequestContributions ?? 0,
      issues: user.issues?.totalCount ?? cc?.totalIssueContributions ?? 0,
      stars,
      repos: user.repositories?.totalCount ?? 0,
      followers: user.followers?.totalCount ?? 0
    },
    languages,
    calendar: cc?.contributionCalendar ?? { totalContributions: 0, weeks: [] }
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`Saved GitHub data to ${path.relative(process.cwd(), OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error("Failed to fetch GitHub data:", err.message);
  process.exit(1);
});
