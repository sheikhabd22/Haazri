# Haazri Backend API

A comprehensive backend system for connecting blue-collar workers with job owners, featuring WhatsApp integration, IVR calls, voice job search, and intelligent job matching.

## 🚀 Features

### Core Functionality
- **User Management**: Worker and Job Owner registration with phone OTP verification
- **Job Posting & Matching**: Intelligent job-worker matching based on skills, location, and availability
- **WhatsApp Integration**: Job notifications and responses via WhatsApp Business API
- **IVR Calls**: Fallback communication for workers without smartphones
- **Voice Job Search**: Speech-to-text job search in multiple Indian languages
- **Real-time Updates**: Socket.io for live location and job updates

### Multi-language Support
- Hindi, English, Telugu, Tamil, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi

### Smart Job Allocation
- Skill-based matching
- Proximity-based ranking
- Experience and rating scoring
- Response time optimization
- Fair allocation system

## 🛠️ Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose
- **Authentication**: JWT with phone OTP verification
- **Communication**: Twilio (WhatsApp & IVR), Meta WhatsApp Business API
- **Speech Processing**: Google Speech-to-Text, OpenAI Whisper
- **Real-time**: Socket.io
- **Security**: Helmet, Rate limiting, bcrypt

## 📁 Project Structure

```
haazri-backend/
├── models/                 # Database schemas
│   ├── Worker.js          # Worker user model
│   ├── JobOwner.js        # Job owner user model
│   └── Job.js             # Job posting model
├── routes/                 # API endpoints
│   ├── auth.js            # Authentication routes
│   ├── workers.js         # Worker-specific routes
│   ├── jobOwners.js       # Job owner routes
│   ├── jobs.js            # Job management routes
│   ├── whatsapp.js        # WhatsApp webhook routes
│   ├── ivr.js             # IVR call routes
│   └── speech.js          # Voice search routes
├── services/               # Business logic
│   ├── otpService.js      # OTP management
│   ├── whatsappService.js # WhatsApp messaging
│   ├── ivrService.js      # IVR call handling
│   ├── speechService.js   # Speech processing
│   └── jobMatchingService.js # Job matching algorithm
├── middleware/             # Custom middleware
│   └── auth.js            # Authentication & authorization
├── server.js              # Main application file
├── package.json           # Dependencies
└── .env.local            # Environment configuration
```

## 🚀 Quick Start

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (local or cloud)
- Twilio account (for WhatsApp & IVR)
- Meta WhatsApp Business API access
- Google Cloud Speech-to-Text API key
- OpenAI API key (optional, for Whisper fallback)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd haazri-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   ```bash
   cp .env.local .env
   # Edit .env with your API keys and configuration
   ```

4. **Database Setup**
   ```bash
   # Start MongoDB (if local)
   mongod
   
   # Or use MongoDB Atlas cloud database
   ```

5. **Run the application**
   ```bash
   # Development mode
   npm run dev
   
   # Production mode
   npm start
   ```

The server will start on port 5000 (or the port specified in your environment variables).

## 🔧 Environment Variables

Create a `.env` file with the following variables:

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# Database
MONGODB_URI=mongodb://localhost:27017/haazri

# JWT Secret
JWT_SECRET=your-super-secret-jwt-key-here

# Twilio Configuration
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=your_twilio_whatsapp_number
TWILIO_VERIFY_SERVICE_SID=your_twilio_verify_service_sid

# WhatsApp Business API
WHATSAPP_BUSINESS_TOKEN=your_whatsapp_business_token
WHATSAPP_PHONE_NUMBER_ID=your_whatsapp_phone_number_id
WHATSAPP_VERIFY_TOKEN=your_webhook_verify_token

# Google APIs
GOOGLE_MAPS_API_KEY=your_google_maps_api_key
GOOGLE_SPEECH_TO_TEXT_API_KEY=your_google_speech_api_key

# OpenAI Whisper
OPENAI_API_KEY=your_openai_api_key

# SMS Gateway
SMS_API_KEY=your_sms_gateway_api_key
SMS_SENDER_ID=HAZRI

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

## 📱 API Endpoints

### Authentication
- `POST /api/auth/send-otp` - Send OTP for phone verification
- `POST /api/auth/verify-otp` - Verify OTP and register user
- `POST /api/auth/login` - Login with phone number
- `POST /api/auth/login-verify` - Verify login OTP
- `GET /api/auth/profile` - Get current user profile
- `PUT /api/auth/profile` - Update user profile
- `POST /api/auth/refresh` - Refresh JWT token

### Workers
- `GET /api/workers/profile` - Get worker profile
- `PUT /api/workers/profile` - Update worker profile
- `PUT /api/workers/location` - Update worker location
- `GET /api/workers/job-recommendations` - Get job recommendations
- `GET /api/workers/job-history` - Get job history
- `GET /api/workers/current-job` - Get current active job
- `PUT /api/workers/availability` - Update availability status
- `GET /api/workers/statistics` - Get worker statistics
- `GET /api/workers/market-insights` - Get market insights
- `GET /api/workers/search-jobs` - Search for jobs
- `PUT /api/workers/skills` - Update skills
- `PUT /api/workers/preferences` - Update preferences

### Job Owners
- `GET /api/job-owners/profile` - Get job owner profile
- `PUT /api/job-owners/profile` - Update job owner profile
- `PUT /api/job-owners/location` - Update location
- `GET /api/job-owners/posted-jobs` - Get posted jobs
- `GET /api/job-owners/active-jobs` - Get active jobs
- `GET /api/job-owners/completed-jobs` - Get completed jobs
- `GET /api/job-owners/worker-recommendations/:jobId` - Get worker recommendations
- `GET /api/job-owners/statistics` - Get statistics
- `GET /api/job-owners/market-insights` - Get market insights
- `POST /api/job-owners/rate-worker/:jobId` - Rate a worker
- `GET /api/job-owners/payment-preferences` - Get payment preferences
- `PUT /api/job-owners/payment-preferences` - Update payment preferences
- `GET /api/job-owners/notification-preferences` - Get notification preferences
- `PUT /api/job-owners/notification-preferences` - Update notification preferences
- `PUT /api/job-owners/deactivate` - Deactivate account

### Jobs
- `POST /api/jobs` - Post a new job
- `GET /api/jobs` - Get all jobs (with filters)
- `GET /api/jobs/:id` - Get job details
- `PUT /api/jobs/:id` - Update job
- `DELETE /api/jobs/:id` - Delete job
- `POST /api/jobs/:id/apply` - Apply for a job
- `POST /api/jobs/:id/process` - Process job applications
- `PATCH /api/jobs/:id/status` - Update job status
- `GET /api/jobs/:id/analytics` - Get job analytics

### WhatsApp Integration
- `POST /api/whatsapp/webhook` - Receive WhatsApp messages
- `GET /api/whatsapp/webhook` - WhatsApp webhook verification

### IVR Calls
- `POST /api/ivr/handle-response` - Handle IVR call responses
- `POST /api/ivr/call-status` - Receive call status updates
- `GET /api/ivr/call-status/:callSid` - Get call status
- `POST /api/ivr/test-call` - Test IVR call generation
- `POST /api/ivr/generate-twill` - Generate TwiML for calls

### Voice Search
- `POST /api/speech/voice-search` - Voice job search
- `POST /api/speech/transcribe` - Speech-to-text transcription
- `GET /api/speech/languages` - Get supported languages
- `POST /api/speech/text-search` - Text-based job search
- `POST /api/speech/test-voice-search` - Test voice search

## 🔐 Authentication

The API uses JWT tokens for authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

## 📊 Job Matching Algorithm

The system uses a three-step matching process:

1. **Skill Matching**: Filter workers by required skills
2. **Proximity Filtering**: Calculate distances and filter by preferred radius
3. **Scoring & Ranking**: Comprehensive scoring based on:
   - Distance (40% weight)
   - Experience (20% weight)
   - Rating (20% weight)
   - Response time (10% weight)
   - Badges (10% weight)
   - Language match bonus

## 🌐 WhatsApp Integration

### Setup
1. Configure Twilio WhatsApp Business API
2. Set up Meta WhatsApp Business API (fallback)
3. Configure webhook endpoints
4. Set verification tokens

### Message Flow
1. Job posted → Find eligible workers
2. Send WhatsApp notifications
3. Workers respond with YES/NO
4. Process responses and update job status
5. Send confirmation messages

## 📞 IVR Integration

### Setup
1. Configure Twilio Programmable Voice
2. Set up webhook endpoints for call handling
3. Configure TwiML generation

### Call Flow
1. Make IVR call to worker
2. Present job details with options
3. Worker responds with key presses
4. Process response and update job status
5. Send confirmation message

## 🗣️ Voice Search

### Supported Languages
- Hindi, English, Telugu, Tamil, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi

### Features
- Speech-to-text transcription
- Keyword extraction (skills, location, time, pay)
- Multi-language support
- Fallback between Google Speech-to-Text and OpenAI Whisper

## 📈 Real-time Features

### Socket.io Events
- `updateLocation` - Worker location updates
- `jobNotification` - New job notifications
- `workerLocationUpdated` - Broadcast location changes
- `newJobAvailable` - Broadcast new jobs

## 🧪 Testing

### Test Endpoints
- `/api/speech/test-voice-search` - Test voice search without auth
- `/api/ivr/test-call` - Test IVR call generation
- `/api/ivr/generate-twill` - Test TwiML generation

### Sample Data
The system includes comprehensive sample data structures for testing all features.

## 🚀 Deployment

### Production Considerations
1. Use environment variables for all sensitive data
2. Set up proper MongoDB indexes
3. Configure rate limiting
4. Set up monitoring and logging
5. Use HTTPS in production
6. Set up proper CORS configuration

### Docker (Optional)
```bash
# Build image
docker build -t haazri-backend .

# Run container
docker run -p 5000:5000 --env-file .env haazri-backend
```

## 📝 API Documentation

### Request/Response Examples

#### Worker Registration
```json
POST /api/auth/verify-otp
{
  "phone": "+919876543210",
  "otp": "123456",
  "userType": "worker",
  "userData": {
    "name": "Rahul Kumar",
    "skills": ["plumbing", "electrical"],
    "experience": 5,
    "location": {
      "coordinates": [77.2090, 28.6139],
      "address": {
        "city": "Delhi",
        "state": "Delhi",
        "pincode": "110001"
      }
    },
    "minHourlyRate": 200,
    "preferredLanguage": "hindi"
  }
}
```

#### Job Posting
```json
POST /api/jobs
{
  "title": "Plumbing repair needed",
  "description": "Fix leaking tap in kitchen",
  "requiredSkills": ["plumbing"],
  "location": {
    "coordinates": [77.2090, 28.6139],
    "address": {
      "city": "Delhi",
      "state": "Delhi",
      "pincode": "110001"
    }
  },
  "payment": {
    "type": "fixed",
    "amount": 500,
    "currency": "INR"
  },
  "estimatedDuration": 2,
  "preferredStartDate": "2024-01-15",
  "urgency": "medium"
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Contact the development team
- Check the documentation

## 🔮 Future Enhancements

- Payment gateway integration
- Advanced analytics dashboard
- Machine learning for better job matching
- Push notifications
- Multi-language app interface
- Advanced worker verification systems
- Integration with government databases
- Blockchain-based trust scoring

---

**Built with ❤️ for the Haazri team**
