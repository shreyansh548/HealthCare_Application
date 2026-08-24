const git = require("isomorphic-git");
const fs = require("fs");
const path = require("path");

const dir = path.resolve(__dirname, "..");

async function setupGitRepo() {
    console.log("1. Initializing Git repository in:", dir);
    await git.init({ fs, dir, defaultBranch: "main" });

    console.log("2. Scanning and adding files according to .gitignore...");
    const files = await git.statusMatrix({ fs, dir });

    for (const [filepath, head, workdir, stage] of files) {
        // workdir === 0 means file does not exist or ignored
        // workdir === 2 means file exists and modified/new
        if (workdir === 2) {
            await git.add({ fs, dir, filepath });
            console.log(`  + Staged: ${filepath}`);
        } else if (workdir === 0 && stage === 1) {
            await git.remove({ fs, dir, filepath });
            console.log(`  - Removed: ${filepath}`);
        }
    }

    console.log("3. Creating initial commit on main branch...");
    const sha = await git.commit({
        fs,
        dir,
        author: {
            name: "Shreyansh Agrawal",
            email: "shreyanshagrawal05@gmail.com"
        },
        message: "feat: complete full-stack healthcare appointment and clinical manager platform"
    });
    console.log("✓ Initial commit created successfully! Commit SHA:", sha);

    console.log("4. Setting remote origin to https://github.com/shreyansh548/HealthCare_Application.git");
    await git.addRemote({
        fs,
        dir,
        remote: "origin",
        url: "https://github.com/shreyansh548/HealthCare_Application.git",
        force: true
    });
    console.log("✓ Remote origin configured successfully!");

    console.log("\n========================================================");
    console.log("🎉 LOCAL GIT REPOSITORY IS READY AND COMMITTED TO MAIN!");
    console.log("========================================================");
}

setupGitRepo().catch(err => {
    console.error("Error setting up git repo:", err);
});
