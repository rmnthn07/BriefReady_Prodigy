import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPortalUrl,
  formatMailtoHref,
  formatWhatsAppHref,
  generateClientMessages,
  generateEmailMessage,
  generateWhatsAppMessage,
  getQuestionsSignature,
  PORTAL_LINK_PLACEHOLDER,
  stripPortalUrl,
} from './clientMessage.ts';

const baseQuestions = [
  {
    text: 'Which payment gateway would you like us to integrate?',
    context: 'Needed to estimate backend integration effort and fees.',
    answer_type: 'single_choice' as const,
    options: ['Stripe', 'Razorpay', 'PayPal'],
    category: 'unclear' as const,
  },
  {
    text: 'Do you have a target launch date in mind?',
    context: null,
    answer_type: 'text' as const,
    options: [],
    category: 'missing' as const,
  },
];

test('generates friendly WhatsApp message with first name, questions, options, and link', () => {
  const msg = generateWhatsAppMessage({
    projectName: 'Acme Storefront',
    clientName: 'Rahul Sharma',
    builderName: 'Manthan',
    roundNo: 1,
    questions: baseQuestions,
    portalUrl: 'https://briefready.app/c/tok123',
  });

  assert.match(msg, /Hey Rahul!/);
  assert.match(msg, /\*Acme Storefront\*/);
  assert.match(msg, /2 quick questions/);
  assert.match(
    msg,
    /1\. Which payment gateway would you like us to integrate\? \(Stripe \/ Razorpay \/ PayPal\)/
  );
  assert.match(msg, /2\. Do you have a target launch date in mind\?/);
  assert.match(msg, /https:\/\/briefready\.app\/c\/tok123/);
  assert.match(msg, /— Manthan$/);
  assert.doesNotMatch(msg, /_Why:/);
});

test('generates formal Email message with full name, subject, options, and sign-off', () => {
  const { subject, body } = generateEmailMessage({
    projectName: 'Acme Storefront',
    clientName: 'Rahul Sharma',
    builderName: 'Manthan',
    roundNo: 1,
    questions: baseQuestions,
    portalUrl: 'https://briefready.app/c/tok123',
  });

  assert.equal(subject, 'Clarification Questions – Acme Storefront');
  assert.match(body, /^Dear Rahul Sharma,/);
  assert.match(body, /following points/);
  assert.match(body, /Options: Stripe, Razorpay, PayPal/);
  assert.match(body, /https:\/\/briefready\.app\/c\/tok123/);
  assert.match(body, /Kind regards,\nManthan$/);
});

test('supports follow-up round wording, singular grammar, and context/options toggles', () => {
  const result = generateClientMessages({
    projectName: 'Portal Refresh',
    clientName: null,
    builderName: 'My Workspace',
    roundNo: 2,
    questions: [baseQuestions[0]],
    portalUrl: null,
    options: {
      includePortalLink: false,
      includeOptions: false,
      includeContext: true,
    },
  });

  assert.match(result.whatsapp, /Hey there!/);
  assert.match(result.whatsapp, /one quick follow-up question/);
  assert.doesNotMatch(result.whatsapp, /^1\./m);
  assert.match(result.whatsapp, /_Why: Needed to estimate backend integration effort and fees\._/);
  assert.doesNotMatch(result.whatsapp, /Stripe/);
  assert.doesNotMatch(result.whatsapp, new RegExp(PORTAL_LINK_PLACEHOLDER.replace(/[[\]]/g, '\\$&')));
  assert.doesNotMatch(result.whatsapp, /My Workspace/);

  assert.equal(
    result.emailSubject,
    'Follow-Up Clarification Question – Portal Refresh (Round 2)'
  );
  assert.match(result.emailBody, /^Hello,/);
  assert.doesNotMatch(result.emailBody, /^1\./m);
  assert.match(result.emailBody, /this item briefly\./);
  assert.match(result.emailBody, /Context: Needed to estimate backend integration effort and fees\./);
  assert.doesNotMatch(result.emailBody, /Options:/);
  assert.doesNotMatch(result.emailBody, /My Workspace/);
});

test('dynamically updates signature and formatting as questions are added, edited, or reordered', () => {
  const sig1 = getQuestionsSignature([baseQuestions[0]]);
  const sig2 = getQuestionsSignature(baseQuestions);
  const sigReordered = getQuestionsSignature([baseQuestions[1], baseQuestions[0]]);
  const sigEdited = getQuestionsSignature([
    { ...baseQuestions[0], text: 'Which payment provider do you prefer?' },
  ]);

  assert.notEqual(sig1, sig2);
  assert.notEqual(sig2, sigReordered);
  assert.notEqual(sig1, sigEdited);

  const single = generateClientMessages({
    projectName: 'Store',
    clientName: 'Asha Rao',
    roundNo: 1,
    questions: [baseQuestions[0]],
  });
  assert.equal(single.emailSubject, 'Clarification Question – Store');
  assert.match(single.whatsapp, /one quick question/);
  assert.doesNotMatch(single.whatsapp, /^1\./m);

  const multi = generateClientMessages({
    projectName: 'Store',
    clientName: 'Asha Rao',
    roundNo: 1,
    questions: baseQuestions,
  });
  assert.equal(multi.emailSubject, 'Clarification Questions – Store');
  assert.match(multi.whatsapp, /2 quick questions/);
  assert.match(multi.whatsapp, /^1\. /m);
  assert.match(multi.whatsapp, /^2\. /m);
});

test('uses portal link placeholder when live URL is unavailable and strips/applies safely', () => {
  const msg = generateWhatsAppMessage({
    projectName: 'App',
    clientName: 'Priya',
    roundNo: 1,
    questions: [baseQuestions[1]],
    portalUrl: null,
  });
  assert.ok(msg.includes(PORTAL_LINK_PLACEHOLDER));

  const url = 'https://briefready.app/c/secret-token-xyz';
  const withUrl = applyPortalUrl(msg, url);
  assert.ok(withUrl.includes(url));
  assert.ok(!withUrl.includes(PORTAL_LINK_PLACEHOLDER));

  const scrubbed = stripPortalUrl(withUrl, url);
  assert.ok(!scrubbed.includes(url));
  assert.ok(scrubbed.includes(PORTAL_LINK_PLACEHOLDER));
});

test('builds safe WhatsApp and mailto share links', () => {
  const waWithPhone = formatWhatsAppHref({
    phone: '+91 98765-43210',
    text: 'Hey Rahul!',
  });
  assert.equal(waWithPhone, 'https://wa.me/919876543210?text=Hey%20Rahul!');

  const waNoPhone = formatWhatsAppHref({ phone: null, text: 'Hi!' });
  assert.equal(waNoPhone, 'https://wa.me/?text=Hi!');

  const mailto = formatMailtoHref({
    to: 'client@example.com',
    subject: 'Questions',
    body: 'Line 1\nLine 2',
  });
  assert.equal(
    mailto,
    'mailto:client%40example.com?subject=Questions&body=Line%201%0ALine%202'
  );
});
