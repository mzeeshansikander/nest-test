# NestJS AI Orchestrator System

A streamlined demonstration of AI agent orchestration architecture built with NestJS. This system showcases multiple specialized AI agents, centralized request routing, shared tooling, and async background job processing in a simplified, self-contained example.

## 🏗️ Architecture Overview

The system follows a clean layered architecture:

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Client Apps   │───▶│  API Gateway     │───▶│  AI Orchestrator │
└─────────────────┘    │  (Controller)    │    │     Service     │
                       └──────────────────┘    └─────────────────┘
                                                        │
                       ┌─────────────────────────────────┼─────────────────────────────────┐
                       │                                 ▼                                 │
                       │                        ┌─────────────────┐                       │
                       │                        │  Agent Registry │                       │
                       │                        │    Service      │                       │
                       │                        └─────────────────┘                       │
                       │                                 │                                 │
        ┌──────────────┼─────────────────────────────────┼─────────────────────────────────┼──────────────┐
        │              │                                 │                                 │              │
        ▼              ▼                                 ▼                                 ▼              ▼
┌─────────────┐ ┌─────────────┐                 ┌─────────────┐                 ┌─────────────┐ ┌─────────────┐
│ Scheduling  │ │   Billing   │                 │ Front Office│                 │   Shared    │ │ Background  │
│   Agent     │ │   Agent     │                 │   Agent     │                 │   Tools     │ │ Job Service │
└─────────────┘ └─────────────┘                 └─────────────┘                 └─────────────┘ └─────────────┘
```

### Key Components

- **AI Orchestrator**: Central hub for routing requests to appropriate agents
- **Agent Registry**: Dynamic agent discovery and routing management  
- **AI Agents**: Three specialized services (scheduling, billing, front-office)
- **Shared Tools**: Essential utilities (validation, formatting, logging) accessible to all agents
- **Background Job Service**: Async job processing with SQS-style interface
- **Health System**: Simplified health monitoring with single endpoint

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd nestjs-ai-orchestrator
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment**
   ```bash
   cp .env.example .env
   ```

4. **Run the application**
   ```bash
   npm run start:dev
   ```

5. **Verify installation**
   ```bash
   curl http://localhost:3000/health
   ```

6. **Explore the API**
   - **Swagger Documentation**: http://localhost:3000/api/docs
   - **Health Check**: http://localhost:3000/health
   - **API Base**: http://localhost:3000/api/v1

## 🔧 Development

### Available Scripts

```bash
# Development
npm run start:dev          # Start in development mode with hot reload
npm run start:debug        # Start in debug mode

# Building
npm run build              # Build the application
npm run start:prod         # Start in production mode

# Testing
npm test                   # Run unit tests
npm run test:watch         # Run tests in watch mode
npm run test:cov           # Run tests with coverage
npm run test:e2e           # Run end-to-end tests
npm run test:property      # Run property-based test examples (simplified)

# Code Quality
npm run lint               # Run ESLint
npm run format             # Format code with Prettier
```

### Environment Configuration

Create a `.env` file based on `.env.example`:

```bash
# Application Settings
PORT=3000
NODE_ENV=development
API_VERSION=1

# CORS Configuration
CORS_ORIGIN=http://localhost:3000

# Logging Configuration
LOG_LEVEL=log

# Health Check Configuration
HEALTH_CHECK_ENABLED=true
HEALTH_CHECK_TIMEOUT=5000

# Background Jobs Configuration
JOBS_MAX_RETRIES=3
JOBS_DEFAULT_TIMEOUT=30000

# AI Agents Configuration
AGENTS_TIMEOUT=10000
AGENTS_MAX_CONCURRENT=10
```

## 📡 API Reference

### Interactive API Documentation

The system provides comprehensive interactive API documentation using Swagger/OpenAPI:

**🔗 Swagger UI**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

The Swagger documentation includes:
- **Complete API specification** with request/response schemas and validation
- **Interactive testing interface** - try endpoints directly from the browser
- **Detailed examples** for all request types and agents
- **Error response documentation** with status codes and error formats
- **Proper request validation** using DTOs with class-validator decorators

**Features:**
- 📋 **Request/Response Models**: Detailed schemas with validation rules
- 🧪 **Try It Out**: Execute API calls directly from the documentation with proper validation
- 📊 **Response Examples**: Sample responses for success and error cases
- 🏷️ **Organized by Tags**: Endpoints grouped by functionality (orchestrator, health)
- 🔍 **Validation**: Real-time request validation with helpful error messages

### Base URL
```
http://localhost:3000/api/v1
```

### Main Orchestrator Endpoints

#### Process Agent Request
```http
POST /api/v1/orchestrator/process
Content-Type: application/json

{
  "type": "schedule_appointment",
  "payload": {
    "action": "schedule",
    "appointmentData": {
      "patientId": "patient-123",
      "providerId": "provider-456",
      "datetime": "2026-02-15T10:00:00Z",
      "duration": 60,
      "type": "consultation"
    }
  },
  "metadata": {
    "source": "web-app",
    "userId": "user-789"
  }
}
```

#### Get System Information
```http
GET /api/v1/orchestrator/info
```

#### Health Check
```http
GET /api/v1/orchestrator/health
```

**Response:**
```json
{
  "success": true,
  "data": {
    "appointment": {
      "appointmentId": "apt-12345",
      "status": "scheduled",
      "datetime": "2026-02-15T10:00:00Z",
      "confirmationCode": "ABC123"
    }
  },
  "metadata": {
    "agentType": "scheduling",
    "requestId": "req-uuid-here",
    "timestamp": "2026-01-22T15:30:00Z",
    "processingTimeMs": 45
  }
}
```

### Agent-Specific Examples

#### 1. Scheduling Agent

**Schedule Appointment:**
```json
{
  "type": "schedule_appointment",
  "payload": {
    "action": "schedule",
    "appointmentData": {
      "patientId": "patient-123",
      "providerId": "provider-456",
      "datetime": "2026-02-15T10:00:00Z",
      "duration": 60,
      "type": "consultation"
    }
  }
}
```

**Cancel Appointment:**
```json
{
  "type": "cancel_appointment",
  "payload": {
    "action": "cancel",
    "cancelData": {
      "appointmentId": "apt-12345",
      "reason": "Patient request"
    }
  }
}
```

**Check Availability:**
```json
{
  "type": "get_availability",
  "payload": {
    "action": "get_availability",
    "availabilityData": {
      "providerId": "provider-456",
      "startDate": "2026-01-15T00:00:00Z",
      "endDate": "2026-01-22T00:00:00Z"
    }
  }
}
```

**Reschedule Appointment:**
```json
{
  "type": "reschedule_appointment",
  "payload": {
    "action": "reschedule",
    "rescheduleData": {
      "appointmentId": "apt-12345",
      "newDatetime": "2026-03-16T14:00:00Z"
    }
  }
}
```

#### 2. Billing Agent

**Process Payment:**
```json
{
  "type": "process_payment",
  "payload": {
    "action": "process_payment",
    "paymentData": {
      "amount": 150.00,
      "currency": "USD",
      "paymentMethod": "credit_card",
      "customerId": "customer-123"
    }
  }
}
```

**Generate Invoice:**
```json
{
  "type": "generate_invoice",
  "payload": {
    "action": "generate_invoice",
    "invoiceData": {
      "customerId": "customer-123",
      "items": [
        {
          "description": "Consultation",
          "amount": 150.00,
          "quantity": 1,
          "unitPrice": 150.00,
          "total": 150.00
        }
      ],
      "dueDate": "2026-03-15"
    }
  }
}
```

**Process Refund:**
```json
{
  "type": "refund_payment",
  "payload": {
    "action": "refund",
    "refundData": {
      "paymentId": "pay-12345",
      "amount": 75.00,
      "reason": "Partial refund"
    }
  }
}
```

**Get Billing History:**
```json
{
  "type": "get_billing_history",
  "payload": {
    "action": "get_history",
    "historyData": {
      "customerId": "customer-123",
      "startDate": "2026-01-01T00:00:00Z",
      "endDate": "2026-01-22T23:59:59Z"
    }
  }
}
```

#### 3. Front Office Agent

**Handle Customer Inquiry:**
```json
{
  "type": "handle_inquiry",
  "payload": {
    "action": "handle_inquiry",
    "inquiryData": {
      "customerId": "customer-123",
      "subject": "Appointment Question",
      "message": "Can I reschedule my appointment?",
      "priority": "medium"
    }
  }
}
```

**Escalate Issue:**
```json
{
  "type": "escalate_issue",
  "payload": {
    "action": "escalate",
    "escalationData": {
      "inquiryId": "inq-12345",
      "reason": "Complex billing issue",
      "targetDepartment": "billing"
    }
  }
}
```

**Get Customer Information:**
```json
{
  "type": "get_customer_info",
  "payload": {
    "action": "get_customer",
    "customerData": {
      "customerId": "customer-123"
    }
  }
}
```

**Update Customer Preferences:**
```json
{
  "type": "update_preferences",
  "payload": {
    "action": "update_preferences",
    "customerData": {
      "customerId": "customer-123",
      "preferences": {
        "communicationMethod": "email",
        "appointmentReminders": true,
        "marketingEmails": false
      }
    }
  }
}
```

### System Information Endpoints

#### Get System Information
```http
GET /api/v1/orchestrator/info
```

**Response:**
```json
{
  "totalAgents": 3,
  "supportedRequestTypes": [
    "schedule_appointment", "cancel_appointment", "reschedule_appointment", "get_availability",
    "process_payment", "generate_invoice", "refund_payment", "get_billing_history",
    "handle_inquiry", "escalate_issue", "get_customer_info", "update_preferences"
  ],
  "agentDetails": [
    {
      "agentType": "scheduling",
      "supportedRequestTypes": ["schedule_appointment", "cancel_appointment", "reschedule_appointment", "get_availability"]
    },
    {
      "agentType": "billing", 
      "supportedRequestTypes": ["process_payment", "generate_invoice", "refund_payment", "get_billing_history"]
    },
    {
      "agentType": "front-office",
      "supportedRequestTypes": ["handle_inquiry", "escalate_issue", "get_customer_info", "update_preferences"]
    }
  ]
}
```

### Health Check Endpoints

#### Orchestrator Health Check
```http
GET /api/v1/orchestrator/health
```

#### System Health Check  
```http
GET /health
```

### Unit Tests
```bash
npm test                    # Run all unit tests
npm run test:watch          # Run tests in watch mode
npm run test:cov            # Run with coverage report
```

### Property-Based Test Examples
```bash
npm run test:property       # Run simplified property-based test examples
```

The system includes two property-based test examples using fast-check:
- **Response Contract Compliance**: Validates that all agent responses follow the standardized format
- **Request Routing Consistency**: Ensures routing decisions are deterministic and consistent

### Integration Tests
```bash
npm run test:e2e           # Run end-to-end tests
```

### Test Structure
```
test/
├── unit/                  # Unit tests for individual components
├── integration/           # Integration tests for module interactions  
├── property/              # Property-based test examples (2 simplified examples)
└── e2e/                   # End-to-end tests for complete workflows
```

## 📊 Monitoring and Health Checks

### Health Endpoints

- **`/health`** - System health status
- **`/api/v1/orchestrator/health`** - Orchestrator-specific health with agent count

### Logging

The system uses structured logging for request tracking:
- Request processing time
- Agent response times  
- Error rates by agent type
- Background job queue length
- Active agent count

## 🏗️ Architecture Details

### Shared Tools

The system includes streamlined shared utilities accessible to all agents:

```typescript
// Essential validation methods
validationService.validateRequired(value, fieldName);
validationService.validateUUID(uuid);
validationService.sanitizeString(input);
validationService.validateObject(obj, requiredFields);

// Formatting utilities
formattingService.formatCurrency(amount, currency);
formattingService.formatDate(date, format);
formattingService.formatPhoneNumber(phone, country);

// Structured logging
loggingService.logInfo(message, context);
loggingService.logError(message, error, context);
loggingService.logWarning(message, context);
```

### Request Flow

1. **Client Request** → API Gateway (Controller)
2. **Controller** → AI Orchestrator Service
3. **Orchestrator** → Agent Registry (route lookup)
4. **Agent Registry** → Specific AI Agent
5. **AI Agent** → Shared Tools (if needed)
6. **AI Agent** → Background Job Service (if async processing needed)
7. **Response** ← Back through the chain

### Error Handling

The system implements comprehensive error handling:

- **Validation Errors**: Input validation at controller level
- **Routing Errors**: Unknown request types return `AGENT_NOT_FOUND`
- **Processing Errors**: Agent failures return `PROCESSING_ERROR`
- **System Errors**: Infrastructure failures return `INTERNAL_ERROR`

All errors follow the standardized response format:

```json
{
  "success": false,
  "error": {
    "code": "AGENT_NOT_FOUND",
    "message": "No agent found to handle request type 'unknown_type'",
    "details": {
      "requestType": "unknown_type",
      "availableTypes": ["schedule_appointment", "..."]
    }
  },
  "metadata": {
    "agentType": "orchestrator",
    "requestId": "req-123",
    "timestamp": "2024-01-10T15:30:00Z",
    "processingTimeMs": 5
  }
}
```

### Background Jobs

The system includes async job processing for long-running operations:

```typescript
// Submit a background job
const jobId = await backgroundJobService.publishJob('send_notification', {
  type: 'appointment_confirmation',
  recipientId: 'customer-123',
  appointmentId: 'apt-456'
});

// Check job status
const status = await backgroundJobService.getJobStatus(jobId);
```
