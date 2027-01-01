'use strict';

module.exports = {
  schemaVersion: 1,
  project: {
    name: 'Eye of God',
    shortName: 'EOG',
    hosting: 'GitHub Pages static site',
    runtimeConfiguration: 'embedded in each page implementation'
  },
  protocol: {
    clearanceVersion: 9,
    assessmentVersion: 5,
    sessionToken: {
      encoding: 'Base32',
      length: 8,
      alphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
      entropyBits: 40,
      storageKey: 'eyeofgod.clearance.v9'
    },
    proof: { algorithm: 'SHA-256', hexLength: 64, storedWithClearance: true }
  },
  gate: {
    entry: 'index.html',
    destination: 'site.html',
    worker: 'assets/js/gate/pow-worker.js',
    profiles: {
      phone: {
        chainRounds: 20, difficultyBits: 12, tailThreshold: 60000,
        memoryMiB: 12, memoryMixRounds: 600, accessesPerRound: 256,
        pbkdf2Iterations: 30000, modularSteps: 30000
      },
      standard: {
        chainRounds: 40, difficultyBits: 16, tailThreshold: 60000,
        memoryMiB: 80, memoryMixRounds: 2500, accessesPerRound: 1024,
        pbkdf2Iterations: 150000, modularSteps: 180000
      },
      cli: {
        chainRounds: 72, difficultyBits: 19, tailThreshold: 0,
        memoryMiB: 128, memoryMixRounds: 4096, accessesPerRound: 1024,
        pbkdf2Iterations: 240000, modularSteps: 300000
      },
      shadowrealm: {
        chainRounds: 72, difficultyBits: 19, tailThreshold: 2184,
        memoryMiB: 128, memoryMixRounds: 122880, accessesPerRound: 1024,
        pbkdf2Iterations: 7200000, modularSteps: 9000000
      }
    }
  },
  honeypots: {
    rootAdmin: {
      path: 'admin.html',
      stageName: 'Northstar Administration',
      defaultWorkBudgetMs: 10000,
      viewerConfidenceScoreForMaximumBudget: 100,
      maximumWorkBudgetMs: 30000,
      worker: 'assets/js/workers/decoy-worker.js'
    },
    bodies: {
      path: 'v2/admin.html',
      stageName: 'THE BODIES',
      visualStyle: 'browser defaults only; no stylesheet',
      imageCount: 3,
      imageProvider: 'CATAAS',
      workBudgetMs: 30000,
      worker: 'assets/js/workers/decoy-worker.js'
    }
  },
  decoyWorkload: {
    name: 'Gates of Hell',
    maximumDurationMs: 30000,
    maximumMemoryMiB: 16,
    maximumWorkersPerPage: 1,
    defaultMemoryMiB: 8,
    chainRounds: 72,
    memoryTouchesPerBatch: 4096,
    modularStepsPerBatch: 64,
    cancellable: true,
    yielding: true
  },
  restrictions: {
    collectCredentials: false,
    collectRequestIp: false,
    transmitViewerProfile: false,
    persistViewerProfile: false,
    issueClearanceFromHoneypot: false,
    infiniteWorkload: false,
    freezeVisitorBrowser: false,
    useNavigatorWebdriverInViewerConfidence: false,
    robotsTxtIsAccessControl: false
  }
};