#!/usr/bin/env node

/**
 * Haazri Backend Startup Script
 * This script helps with development setup and testing
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Haazri Backend Startup Script');
console.log('================================\n');

// Check if .env file exists
const envPath = path.join(__dirname, '.env');
const envLocalPath = path.join(__dirname, '.env.local');

if (!fs.existsSync(envPath)) {
  if (fs.existsSync(envLocalPath)) {
    console.log('📋 Copying .env.local to .env...');
    fs.copyFileSync(envLocalPath, envPath);
    console.log('✅ Environment file created from .env.local');
  } else {
    console.log('⚠️  No .env or .env.local file found!');
    console.log('Please create a .env file with your configuration.');
    console.log('You can copy from .env.local.example if available.\n');
  }
} else {
  console.log('✅ Environment file (.env) found');
}

// Check if node_modules exists
const nodeModulesPath = path.join(__dirname, 'node_modules');
if (!fs.existsSync(nodeModulesPath)) {
  console.log('📦 Installing dependencies...');
  const install = spawn('npm', ['install'], { stdio: 'inherit' });
  
  install.on('close', (code) => {
    if (code === 0) {
      console.log('✅ Dependencies installed successfully');
      startServer();
    } else {
      console.log('❌ Failed to install dependencies');
      process.exit(1);
    }
  });
} else {
  console.log('✅ Dependencies already installed');
  startServer();
}

function startServer() {
  console.log('\n🚀 Starting Haazri Backend...');
  console.log('📱 Environment: Development');
  console.log('🌐 Server will be available at: http://localhost:5000');
  console.log('🔍 Health check: http://localhost:5000/health');
  console.log('\nPress Ctrl+C to stop the server\n');
  
  const server = spawn('npm', ['run', 'dev'], { stdio: 'inherit' });
  
  server.on('close', (code) => {
    console.log(`\n🛑 Server stopped with code ${code}`);
    process.exit(code);
  });
  
  // Handle process termination
  process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    server.kill('SIGINT');
  });
  
  process.on('SIGTERM', () => {
    console.log('\n🛑 Shutting down server...');
    server.kill('SIGTERM');
  });
}

// Display helpful information
console.log('\n📚 Available Commands:');
console.log('  npm run dev     - Start development server');
console.log('  npm start       - Start production server');
console.log('  npm test        - Run tests');
console.log('  npm run build   - Build for production\n');

console.log('🔧 Configuration:');
console.log('  - Edit .env file for environment variables');
console.log('  - MongoDB should be running on configured URI');
console.log('  - Set up API keys for Twilio, WhatsApp, Google APIs\n');

console.log('📱 API Endpoints:');
console.log('  - Health: GET /health');
console.log('  - Auth: POST /api/auth/send-otp');
console.log('  - Jobs: GET /api/jobs');
console.log('  - Workers: GET /api/workers/profile');
console.log('  - Job Owners: GET /api/job-owners/profile\n');

console.log('🌐 Webhooks:');
console.log('  - WhatsApp: POST /api/whatsapp/webhook');
console.log('  - IVR: POST /api/ivr/handle-response');
console.log('  - Speech: POST /api/speech/voice-search\n');
