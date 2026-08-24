const git = require("isomorphic-git");
const http = require("isomorphic-git/http/node");
const fs = require("fs");
const path = require("path");

const dir = path.resolve(__dirname, "..");
const token = process.env.GITHUB_TOKEN || process.argv[2];

async function pushToGitHub() {
    if (!token) {
        console.log("------------------------------------------------------------------");
        console.log("ℹ️  To push via this Node script, provide your GitHub Personal Access Token (PAT):");
        console.log("   node scripts/gitPush.js <YOUR_GITHUB_TOKEN>");
        console.log("   or set GITHUB_TOKEN in your environment.");
        console.log("\n💡 Alternatively, if you have Git / Git Bash / VS Code:");
        console.log("   Open VS Code Source Control tab (Ctrl+Shift+G) and click 'Publish Branch'");
        console.log("   or in Git Bash: git push -u origin main");
        console.log("------------------------------------------------------------------");
        return;
    }

    console.log("Pushing main branch to https://github.com/shreyansh548/HealthCare_Application.git...");
    const pushResult = await git.push({
        fs,
        http,
        dir,
        remote: "origin",
        ref: "main",
        onAuth: () => ({ username: token }),
        force: true
    });

    console.log("✓ PUSH TO GITHUB SUCCESSFUL!", pushResult);
}

pushToGitHub().catch(err => {
    console.error("Push failed:", err.message);
});
