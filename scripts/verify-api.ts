import {
  CreateOfferInputSchema,
  CreateConversationMessageSchema,
  CreateRequestInputSchema,
  MarketRequestSchema,
  OfferSchema,
  parseBudgetAmount,
  RequestStatusEnum,
} from '../lib/db/types'

async function runTests() {
  let passed = 0
  let failed = 0

  function assert(condition: boolean, name: string) {
    if (condition) {
      console.log(`PASS: ${name}`)
      passed++
    } else {
      console.error(`FAIL: ${name}`)
      failed++
    }
  }

  const requestId = '123e4567-e89b-42d3-a456-426614174000'
  const validRequest = {
    id: requestId,
    title: 'Local delivery request',
    category: 'Services',
    location: 'Nairobi, KE',
    budget: 'KES 4,500',
    budgetAmount: 4500,
    currency: 'KES',
    status: 'open',
    time: 'Just now',
    initials: 'LD',
    color: '#d9e4e1',
    createdAt: new Date().toISOString(),
    description: 'Please share availability and delivery timing.',
  }

  assert(MarketRequestSchema.safeParse(validRequest).success, 'Public request schema accepts UUID-backed persisted request')
  assert(!MarketRequestSchema.safeParse({ ...validRequest, id: '1' }).success, 'Public request schema rejects legacy numeric IDs')
  assert(RequestStatusEnum.safeParse('completed').success, 'Completed request status is supported')
  assert(!RequestStatusEnum.safeParse('pending-demo').success, 'Unknown request status is rejected')

  const validInput = CreateRequestInputSchema.safeParse({
    title: 'Local delivery request',
    category: 'Services',
    location: 'Nairobi, KE',
    budget: 'KES 4,500',
    description: 'Please share availability and delivery timing.',
  })
  assert(validInput.success, 'Request input accepts valid marketplace content')
  assert(!CreateRequestInputSchema.safeParse({
    title: 'No',
    category: 'Unknown',
    location: 'N',
    budget: 'not money',
  }).success, 'Request input rejects invalid title, category, location, and budget')

  assert(parseBudgetAmount('KES 45,000.50') === 45000.5, 'Budget parser accepts KES amounts with separators and cents')
  assert(parseBudgetAmount('0') === null, 'Budget parser rejects zero')
  assert(parseBudgetAmount('KES 2,000<script>') === null, 'Budget parser rejects malformed input')

  assert(CreateOfferInputSchema.safeParse({ amount: 1250, notes: 'Available this week.' }).success, 'Offer input accepts a positive amount and note')
  assert(!CreateOfferInputSchema.safeParse({ amount: 0 }).success, 'Offer input rejects non-positive amounts')
  assert(CreateConversationMessageSchema.safeParse({
    body: 'I can deliver it tomorrow.',
  }).success, 'Conversation input accepts a text message')
  assert(CreateConversationMessageSchema.safeParse({
    body: 'I can source it for KES 7,500.',
    messageType: 'counter_offer',
    metadata: {
      amount: 7500,
      currency: 'KES',
      acceptsTrade: false,
      tradeTerms: '',
      estimatedDeliveryAt: null,
    },
  }).success, 'Conversation input accepts a structured counter-offer')
  assert(!CreateConversationMessageSchema.safeParse({
    body: 'Counter',
    messageType: 'counter_offer',
    metadata: { amount: 10_000_000_000 },
  }).success, 'Conversation input rejects unsupported counter-offer amounts')
  assert(!CreateConversationMessageSchema.safeParse({
    body: 'Counter',
    messageType: 'counter_offer',
    metadata: { amount: 100, proofUrl: 'https://example.test/proof.jpg' },
  }).success, 'Conversation input rejects unconfigured proof attachment metadata')
  assert(!CreateConversationMessageSchema.safeParse({
    body: 'Text',
    metadata: { amount: 100 },
  }).success, 'Conversation input rejects structured offer fields on plain text')
  assert(!CreateConversationMessageSchema.safeParse({
    body: 'Proof',
    messageType: 'proof_photo',
  }).success, 'Conversation input rejects proof-photo messages until uploads are configured')
  assert(OfferSchema.safeParse({
    id: requestId,
    requestId,
    amount: 1250,
    sellerId: requestId,
    status: 'pending',
    createdAt: new Date().toISOString(),
  }).success, 'Persisted offer schema accepts UUID participants')

  const { rateLimiter } = await import('../lib/rate-limit')
  const rateLimitKey = `test_client_${Date.now()}`
  for (let index = 0; index < 5; index++) rateLimiter.check(rateLimitKey, 5, 1000)
  const blocked = rateLimiter.check(rateLimitKey, 5, 1000)
  assert(!blocked.success && blocked.remaining === 0, 'Rate limiter blocks requests after configured threshold')

  const { sanitizeText } = await import('../lib/sanitize')
  const sanitized = sanitizeText('<script>alert(1)</script>')
  assert(!sanitized.includes('<script>') && sanitized.includes('&lt;script&gt;'), 'Text sanitizer escapes markup')

  const { idempotencyStore } = await import('../lib/idempotency')
  const idempotencyKey = `test-idem-${Date.now()}`
  idempotencyStore.setInFlight(idempotencyKey)
  assert(idempotencyStore.checkInFlight(idempotencyKey), 'Idempotency store marks an in-flight operation')
  idempotencyStore.set(idempotencyKey, 201, { 'content-type': 'application/json' }, '{"success":true}')
  assert(!idempotencyStore.checkInFlight(idempotencyKey), 'Stored idempotent result clears in-flight state')
  assert(idempotencyStore.get(idempotencyKey)?.statusCode === 201, 'Idempotency store returns the cached response')

  console.log(`\nTest results: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

runTests().catch((error) => {
  console.error('Test suite failed:', error)
  process.exit(1)
})
