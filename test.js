import "dotenv/config";
import express from "express";
import crypto from "crypto";
import crc32 from "buffer-crc32";
import fs from "fs/promises";
import fetch from "node-fetch";

// Note: PayPal only delivers webhooks to port 443 (HTTPS).
// Development ports can be used in a forwarding configuration, set 443 if this is front-facing.
const {
  LISTEN_PORT = 8888,
  LISTEN_PATH = "/",
  CACHE_DIR = ".",
  PAYPAL_AUTH_WEBHOOK_ID = "<from when the listener URL was subscribed>",
} = process.env;

async function downloadAndCache(url, cacheKey) {
  if (!cacheKey) {
    cacheKey = url.replace(/\W+/g, "-");
  }
  const filePath = `${CACHE_DIR}/${cacheKey}`;

  // Check if cached file exists
  const cachedData = await fs.readFile(filePath, "utf-8").catch(() => null);
  if (cachedData) {
    return cachedData;
  }

  // Download the file if not cached
  const response = await fetch(url);
  const data = await response.text();
  await fs.writeFile(filePath, data);

  return data;
}

async function verifySignature(event, headers) {
  const transmissionId = headers["paypal-transmission-id"];
  const timeStamp = headers["paypal-transmission-time"];
  const crc = parseInt("0x" + crc32(event).toString("hex")); // hex crc32 of raw event data, parsed to decimal form

  const message = `${transmissionId}|${timeStamp}|${PAYPAL_AUTH_WEBHOOK_ID}|${crc}`;
  console.log(`Original signed message ${message}`);

  const certPem = await downloadAndCache(headers["paypal-cert-url"]);

  // Create buffer from base64-encoded signature
  const signatureBuffer = Buffer.from(
    headers["paypal-transmission-sig"],
    "base64"
  );

  // Create a verification object
  const verifier = crypto.createVerify("SHA256");

  // Add the original message to the verifier
  verifier.update(message);

  return verifier.verify(certPem, signatureBuffer);
}

const headers = {
  "content-length": "1995",
  "correlation-id": "f84e08dd24611",
  "paypal-transmission-id": "dce923ab-9b2f-11f0-b33e-13c10cfc5c28",
  "paypal-transmission-sig":
    "PGt0PcIifvvTZlJSB9IysY3QeHB88ALEKMfEDpE/TVKEQyRQkCtAzt2Kl/eXB5ROXXs2pEWS5MQQUtU0lABfsiF1gi1t6Tzk+/Ff0kIn9FtuLKXwgLebCZFX9KJwbkwofzjslwJsLYU1fH+7mNrtc+GundrqtWTCh5HnxRa2/55oiluekQFNbMrS1IA00ZyT9dXs6ECrmBTeZ60j6JV0sAcksIRl+Nye2/GZ0pMQCsj/Eds01wnXhnqlkMRk1aVYRvzYjhFu2B7xod38Ttw/rTn/6yUovJav56tHQ3y7wINeCpZfUSofQrrkZi0F3obBabclfQxmE3zoZh1277tLdw==",
  "paypal-auth-algo": "SHA256withRSA",
  "paypal-cert-url":
    "https://api.paypal.com/v1/notifications/certs/CERT-360caa42-fca2a594-b0d12406",
  "paypal-auth-version": "v2",
  "paypal-transmission-time": "2025-09-26T23:23:52Z",
  "content-type": "application/json",
  "user-agent": "PayPal/AUHD-1.0-1",
  accept: "*/*",
  host: "webhook.site",
};
const body = {
  id: "WH-19973937YW279670F-02S63370HL636500Y",
  event_version: "1.0",
  create_time: "2016-04-28T11:29:31Z",
  resource_type: "Agreement",
  event_type: "BILLING.SUBSCRIPTION.CREATED",
  summary: "A billing subscription was created",
  resource: {
    id: "I-PE7JWXKGVN0R",
    shipping_address: {
      recipient_name: "Cool Buyer",
      line1: "3rd st",
      line2: "cool",
      city: "San Jose",
      state: "CA",
      postal_code: "95112",
      country_code: "US",
    },
    plan: {
      curr_code: "USD",
      links: [],
      payment_definitions: [
        {
          type: "TRIAL",
          frequency: "Month",
          frequency_interval: "1",
          amount: { value: "5.00" },
          cycles: "5",
          charge_models: [
            { type: "TAX", amount: { value: "1.00" } },
            { type: "SHIPPING", amount: { value: "1.00" } },
          ],
        },
        {
          type: "REGULAR",
          frequency: "Month",
          frequency_interval: "1",
          amount: { value: "10.00" },
          cycles: "15",
          charge_models: [
            { type: "TAX", amount: { value: "2.00" } },
            { type: "SHIPPING", amount: { value: "1.00" } },
          ],
        },
      ],
      merchant_preferences: {
        setup_fee: { value: "0.00" },
        auto_bill_amount: "YES",
        max_fail_attempts: "21",
      },
    },
    payer: {
      payment_method: "paypal",
      status: "verified",
      payer_info: {
        email: "coolbuyer@example.com",
        first_name: "Cool",
        last_name: "Buyer",
        payer_id: "XLHKRXRA4H7QY",
        shipping_address: {
          recipient_name: "Cool Buyer",
          line1: "3rd st",
          line2: "cool",
          city: "San Jose",
          state: "CA",
          postal_code: "95112",
          country_code: "US",
        },
      },
    },
    agreement_details: {
      outstanding_balance: { value: "0.00" },
      num_cycles_remaining: "5",
      num_cycles_completed: "0",
      final_payment_due_date: "2017-11-30T10:00:00Z",
      failed_payment_count: "0",
    },
    description: "desc",
    state: "Pending",
    links: [
      {
        href: "https://api.paypal.com/v1/payments/billing-agreements/I-PE7JWXKGVN0R",
        rel: "self",
        method: "GET",
      },
    ],
    start_date: "2016-04-30T07:00:00Z",
  },
  links: [
    {
      href: "https://api.paypal.com/v1/notifications/webhooks-events/WH-19973937YW279670F-02S63370HL636500Y",
      rel: "self",
      method: "GET",
    },
    {
      href: "https://api.paypal.com/v1/notifications/webhooks-events/WH-19973937YW279670F-02S63370HL636500Y/resend",
      rel: "resend",
      method: "POST",
    },
  ],
};

// const event = request.body;
const event = JSON.stringify(body);
const data = JSON.parse(event);

const isSignatureValid = await verifySignature(event, headers);
// const isSignatureValid = await verifySignature(event, fixedHeaders);

if (isSignatureValid) {
  console.log("Signature is valid.");

  // Successful receipt of webhook, do something with the webhook data here to process it, e.g. write to database
  console.log(`Received event`, JSON.stringify(data, null, 2));
} else {
  console.log(
    `Signature is not valid for ${data?.id} ${headers?.["correlation-id"]}`
  );
  // Reject processing the webhook event. May wish to log all headers+data for debug purposes.
}

// app.listen(LISTEN_PORT, () => {
//   console.log(`Node server listening at http://localhost:${LISTEN_PORT}/`);
// });
