# SalbaPagkain: Surplus Food Rescue

**Developer:** Leo Anthony Abriol (BSIT-3B)

## The Problem

Bakeries and restaurants in Sta. Lumina throw away unsold food every day. At the same time, nearby feeding programs need more food. Sometimes, donations arranged through chat arrive too late, and the food spoils before it can be collected.

SalbaPagkain aims to solve this problem by allowing food donors to post their extra food and letting verified partner groups claim it.

## General Objective

To build a platform where food donors can share their surplus food and partner groups can claim it before it expires.

## Roles

| Role | What they can do |
|---|---|
| Food Donor | Post surplus food, manage their own food posts, view claims, and schedule or manage pickups for their food. |
| Partner Group | Browse available food, claim food, and view or manage their own claims and pickup details. |
| Admin | View user accounts and verify or unverify food donors and partner groups. |

## Resources (Database Tables)

### Users
- `id`
- `name`
- `email`
- `password_hash`
- `role`
- `is_verified`
- `created_at`

Stores the accounts of donors, partner groups, and admins. Passwords are saved as hashes for security.

### Food Posts
- `id`
- `donor_id`
- `item`
- `quantity`
- `best_before`
- `description`
- `status`
- `created_at`
- `updated_at`

Stores the surplus food posted by donors.

Food post statuses: `available`, `claimed`, `expired`, `removed`.

### Claims
- `id`
- `food_post_id`
- `partner_group_id`
- `status`
- `claimed_at`
- `updated_at`

Stores the food claimed by partner groups.

Claim statuses: `pending`, `cancelled`, `completed`.

### Pickups
- `id`
- `food_post_id`
- `donor_id`
- `partner_group_id`
- `pickup_status`
- `pickup_time`
- `confirmed_at`
- `notes`
- `created_at`
- `updated_at`

Stores the pickup details for claimed food.

Pickup statuses: `pending`, `confirmed`, `completed`, `cancelled`, `missed`.

## Rules

1. Users must log in before accessing protected API features.
2. Only admins can verify or unverify donor and partner accounts.
3. Only verified food donors can create food posts.
4. Donors can update or remove only their own food posts.
5. Partner groups must be verified before they can claim food.
6. Partners can only claim available food that has not expired and belongs to a verified donor.
7. The first partner group to claim a food post gets it. Other partners can no longer claim the same post.
8. Food posts must expire when their best-before time has passed.
9. Partner groups can view and manage only their own claims.
10. Donors can only manage pickups connected to their own food posts.
11. Database queries must use prepared statements to help prevent SQL injection.

## Key Feature: First-Claim-Wins

The most important feature of SalbaPagkain is that the first partner group to claim available food gets it.

The PHP API checks the food post and locks its database record before saving a claim. This prevents two partner groups from successfully claiming the same food at the same time.

After a successful claim:
- The food post becomes unavailable to other partners.
- A claim record is created.
- A pickup record is automatically created.

When a claim is cancelled or deleted, the food post can become available again, but only if its best-before time has not passed.

The API also checks food posts during requests and marks them as expired when their best-before time has passed.

## API Endpoints

The PHP API files are inside the `api/` folder.

| File | Methods | Purpose |
|---|---|---|
| `health.php` | GET | Checks the API and database connection. |
| `auth.php` | GET, POST, DELETE | Checks the login session, logs in, and logs out users. |
| `admin.php` | GET, PUT | Lists user accounts and updates their verification status. |
| `food_posts.php` | GET, POST, PUT, DELETE | Lists, creates, updates, and removes food posts. |
| `claims.php` | GET, POST, PUT, DELETE | Lists, creates, updates, and deletes claims. |
| `pickups.php` | GET, POST, PUT, DELETE | Lists, schedules, updates, and deletes pickups. |

## Search and Pagination

The food posts API supports searching and pagination.

- Use `search` to find food posts by item name.
- Use `page` to view different pages of results.
- The API displays up to 20 records per page.
- Partner groups only see available food from verified donors.

## Backend Notes for Activities 3 and 4

- `database.sql` creates the four main tables: `users`, `food_posts`, `claims`, and `pickups`.
- The database name is `salbapagkain_db`.
- The SQL file also includes sample accounts and food posts for testing.
- Re-importing `database.sql` resets the project tables and restores the sample data.
- The API uses PHP sessions for login. Postman must keep the session cookies when testing protected requests.
- Food posts are not completely deleted from the database. Their status changes to `removed` instead.
- Cancelled claims remain in the database as part of the claim history.
- Food posts are marked as expired when the API checks them after their best-before time. This is handled by PHP during API requests, not by a separate background process.
- The partner dashboard refreshes available food, claims, and pickups every five seconds.

## Security

- Passwords are stored as hashes, not plain text.
- The API uses `password_verify()` to check login passwords.
- Protected endpoints check the user's session and role.
- Active API database operations use PDO prepared statements, including fixed SQL statements.
- Database settings are kept in a local configuration file instead of being placed directly in the API code.

## Development Workflow

- All activity work is done on the `dev` branch.
- Commit and push completed changes to `dev`.
- Submit the final changes through a pull request to `main`.

**Final pull request deadline:** December 4, 2026.