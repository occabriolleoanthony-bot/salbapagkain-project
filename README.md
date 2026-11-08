# My system: SalbaPagkain: Surplus Food Rescue

Developer: Leo Anthony Abriol (BSIT-3B)

### The problem in my own words

Bakeries and restaurants often have extra food that goes to waste, while nearby feeding programs and partner groups need food. Sometimes donations are arranged through chat, which can cause delays and food may spoil before it reaches people who need it. SalbaPagkain will provide a platform where donors can post available food and partner groups can claim it quickly.

# Roles

| Role | What they can do |
| --- | --- |
| Food Donor | Create and manage their food posts and confirm food pickups. |
| Partner Group | Browse available food posts, claim food, and manage their own claims. |
| Admin | Verify food donors and partner groups and manage the platform. |

# Resources (my database tables)

| Resource | Fields |
| --- | --- |
| Food Posts | id, donor_id, item, quantity, best_before |
| Claims | id, food_post_id, partner_group_id, status, claimed_at |
| Pickups | id, food_post_id, donor_id, partner_group_id, pickup_status |

# Key feature

The first partner group to claim an available food post gets it, and the post disappears from the list for other users. PHP must check this rule on the server to prevent multiple groups from claiming the same food post, even if someone tries to bypass the React interface.

# Rules (who can do what)

- Food donors can only manage their own food posts and confirm their pickups.
- Partner groups can only claim available food posts and view their own claims.
- Admins can verify food donors and partner groups.
- A food post can only be claimed by the first partner group that successfully claims it.
- Food posts automatically expire when their best-before time is reached.

# Key feature

When a partner group claims a food post, the system removes it from the available list so other groups cannot claim the same food. Posts also expire automatically when their best-before time is reached.

PHP must check these rules on the server to prevent multiple groups from claiming the same food, even if someone tries to bypass the React interface.

# Rules (who can do what)

- Food Donors can create, update, and delete their own food posts and confirm pickups.
- Partner Groups can browse available food posts, claim them, and view only their own claims.
- Admins can verify food donors and partner groups and manage the platform.