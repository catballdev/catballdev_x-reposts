import { readFileSync, mkdirSync, writeFileSync, renameSync, unlinkSync, openSync, closeSync, accessSync, fsyncSync } from 'node:fs';
import { join, basename } from 'node:path';

const BOT_DIR = (() => {
  if (process.env.MAKEFUN_BOT_DIR) {
    return process.env.MAKEFUN_BOT_DIR;
  }
  try {
    accessSync('POSTS.json');
    return process.cwd();
  } catch {
    return '/bot';
  }
})();
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Check for --help flag
if (process.argv[2] === '--help') {
  console.log('Usage: node main.ts');
  console.log('Copies POSTS.json from the bot directory to the output directory.');
  console.log('Environment variables:');
  console.log('  MAKEFUN_BOT_DIR   - Bot directory (default: /bot)');
  console.log('  MAKEFUN_OUTPUT_DIR - Output directory (default: /output)');
  process.exit(0);
}

const ENTRY_NAME = 'catballdev_x-reposts';

// Read and validate POSTS.json
let rawContent: string;
try {
  rawContent = readFileSync(join(BOT_DIR, 'POSTS.json'), 'utf8');
} catch (err) {
  console.error(`Error: Cannot read POSTS.json from ${BOT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

let parsed: unknown;
try {
  parsed = JSON.parse(rawContent);
} catch (err) {
  console.error(`Error: POSTS.json is not valid JSON: ${(err as Error).message}`);
  process.exit(1);
}

// Validate shape
if (typeof parsed !== 'object' || parsed === null) {
  console.error('Error: POSTS.json must be an object');
  process.exit(1);
}
const obj = parsed as Record<string, unknown>;
if (!('posts' in obj)) {
  console.error('Error: POSTS.json must have a "posts" property');
  process.exit(1);
}
const posts = obj.posts;
if (!Array.isArray(posts)) {
  console.error('Error: "posts" must be an array');
  process.exit(1);
}

// Validate array length (1-15 posts)
const count = posts.length;
if (count < 1) {
  console.error('Error: "posts" array must have at least 1 element');
  process.exit(1);
}
if (count > 15) {
  console.error('Error: "posts" array must have at most 15 elements');
  process.exit(1);
}

// Validate each post is a string and looks like an X/Twitter URL
const seenIds = new Set<string>();
for (let i = 0; i < count; i++) {
  const item = posts[i];
  if (typeof item !== 'string') {
    console.error(`Error: Post at index ${i} must be a string`);
    process.exit(1);
  }
  const url = item;
  
  // Check for duplicate post IDs
  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname;
    
    if (host !== 'x.com' && host !== 'twitter.com') {
      console.error(`Error: Post at index ${i} has invalid host: ${host} (expected x.com or twitter.com)`);
      process.exit(1);
    }
    
    // Extract post ID from pathname (e.g., /username/status/12345)
    const parts = urlObj.pathname.split('/').filter(p => p);
    if (parts.length < 3) {
      console.error(`Error: Post at index ${i} has invalid path: ${url}`);
      process.exit(1);
    }
    const postId = parts[2];
    
    if (seenIds.has(postId)) {
      console.error(`Error: Duplicate post ID: ${postId}`);
      process.exit(1);
    }
    seenIds.add(postId);
  } catch (e) {
    console.error(`Error: Post at index ${i} is not a valid URL: ${url}`);
    process.exit(1);
  }
}

// Create output directory
try {
  mkdirSync(OUTPUT_DIR, { recursive: true });
} catch (err) {
  console.error(`Error: Cannot create output directory ${OUTPUT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

// Write atomically via temp file
const outputPath = join(OUTPUT_DIR, 'POSTS.json');
const tempPath = join(OUTPUT_DIR, `.POSTS.json.tmp-${process.pid}`);

try {
  writeFileSync(tempPath, rawContent, 'utf8');
  const fd = openSync(tempPath);
  try {
    fsyncSync(fd);
    closeSync(fd);
  } catch (err) {
    try { unlinkSync(tempPath); } catch {
      // Ignore cleanup errors
    }
    process.exit(1);
  }
  renameSync(tempPath, outputPath);
} catch (err) {
  console.error(`Error: Cannot write POSTS.json to ${OUTPUT_DIR}: ${(err as Error).message}`);
  try {
    unlinkSync(tempPath);
  } catch {
    // Ignore cleanup errors
  }
  process.exit(1);
}

console.log(`${ENTRY_NAME}: handing in ${count} posts`);

process.exit(0);