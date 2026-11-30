# WatchUsParty Privacy Policy — Draft

Last updated: 30 November 2026

This is a technical draft for the current prototype, not a final legal policy.

## Data processed
The prototype stores usernames, password hashes, account creation and Terms acceptance timestamps, revocable login-session records, party names and visibility, invite codes for private parties, party memberships, selected media URLs/titles, playback state, and chat messages.

Passwords are hashed using Node.js scrypt. Bearer tokens are signed and associated with server-side sessions. Never reuse passwords from other services.

## Why data is processed
Data is used to create and secure accounts, authorize party access, synchronize playback commands, deliver chat, restore room state after reconnects, prevent abuse, and operate the service.

## Sharing
Party members can see the room's shared media URL/title, playback state, member usernames, and chat messages. Public party metadata is visible to signed-in users. Private invite codes should only be shared with intended participants. The project does not intentionally send media URLs to third-party content hosts.

## Retention and deletion
The prototype has no self-service account deletion or retention scheduler yet. Deleting an account through database administration cascades related sessions, hosted parties, memberships, and messages. Operational backups may retain copies until their retention period ends.

## Security
The API uses HTTPS in production deployments, server-side session revocation, password hashing, request validation, rate limiting, and database access controls when correctly configured. No internet service can guarantee absolute security.

## Your rights and contact
Before public release, the operator must specify its legal identity, contact address, data controller, hosting regions, subprocessors, retention periods, applicable user rights, complaint route, and age requirements. Have this policy reviewed for every jurisdiction in which the service is offered.
