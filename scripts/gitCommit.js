const git = require("isomorphic-git");
const fs = require("fs");
const path = require("path");

const dir = path.resolve(__dirname, "..");

async function commitChanges() {
    console.log("1. Scanning status matrix in:", dir);
    const matrix = await git.statusMatrix({ fs, dir });

    let stagedCount = 0;
    for (const [filepath, head, workdir, stage] of matrix) {
        if (workdir === 2 || (workdir === 2 && head !== 1)) {
            await git.add({ fs, dir, filepath });
            console.log(`  + Staged: ${filepath}`);
            stagedCount++;
        } else if (workdir === 0 && stage === 1) {
            await git.remove({ fs, dir, filepath });
            console.log(`  - Removed: ${filepath}`);
            stagedCount++;
        }
    }

    if (stagedCount === 0) {
        console.log("No modified or untracked files to commit.");
        return;
    }

    console.log("2. Creating commit...");
    const sha = await git.commit({
        fs,
        dir,
        author: {
            name: "Shreyansh Agrawal",
            email: "shreyanshagrawal05@gmail.com"
        },
        message: "fix(deployment): add vercel.json, root build script, SPA rewrites, and environment-based API URL"
    });

    console.log("✓ Commit created successfully! SHA:", sha);
}

commitChanges().catch(err => {
    console.error("Error creating commit:", err);
});
