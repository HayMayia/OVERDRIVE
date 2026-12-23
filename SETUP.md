# Connect Firebase

The site already works without Firebase: visitors can see the games and snacks, play the warm-up rounds and build a snack order. Firebase adds the live parts: high scores, prize winners, stock changes, announcements and Stall Admin.

It runs on Firebase's free Spark plan. You don't need a card.

**Coming from the old OVERDRIVE site?** Three things changed:

- There is no list of admin emails to edit, and no email verification. You approve each admin by adding their user ID to the database (step 4).
- You don't edit the rules file. Paste it exactly as it is.
- You don't import the seed file. One button in Stall Admin loads the games and snacks (step 6).

Use a new Firebase project. The game IDs and the rules are different, so the old database won't fit.

---

## 1. Create the project

1. Open the [Firebase Console](https://console.firebase.google.com/) and sign in with Google.
2. Click **Create a project** and name it, for example `overdrive-2026`.
3. You can turn Google Analytics off. Finish creating the project.

## 2. Create the database and paste the rules

1. In the left menu open **Realtime Database**. Make sure it isn't Firestore, which is a different product.
2. Click **Create Database**.
3. For the location, pick **Singapore (asia-southeast1)**. It's the closest one to India.
4. Choose **Start in locked mode** and click **Enable**.
5. Open the **Rules** tab and delete everything in the box.
6. Open [`database.rules.json`](database.rules.json) in this repository, copy all of it and paste it in.
7. Click **Publish**.

## 3. Create the sign-ins

1. In the left menu open **Authentication** and click **Get started**.
2. Under **Sign-in method**, choose **Email/Password**, turn on the first switch and click **Save**.
3. Open the **Users** tab and click **Add user**. Enter an email and a strong password for yourself.
4. Repeat for every person who will run the stall.

Each person now has a **User UID** in the table, a long code such as `k3Jx…`. You need it in the next step.

## 4. Approve the admins

1. Go back to **Realtime Database** and open the **Data** tab.
2. Hover over the top line (your database address) and click **+**.
3. Type `admins` as the key. Click the **+** next to it to add something inside it.
4. Paste a person's **User UID** as the key and type `true` as the value. Don't put quotes around `true`.
5. Add one line like that for each admin, then click **Add**.

It should look like this:

```
admins
  k3JxExampleUserIdOne: true
  p9TmExampleUserIdTwo: true
```

To remove an admin later, delete their line. It takes effect straight away.

## 5. Put your project's values in `config.js`

1. Click the gear icon, then **Project settings**.
2. Under **General**, scroll to **Your apps** and click the web icon **`</>`**.
3. Give it any nickname. Leave Firebase Hosting unticked. Click **Register app**.
4. Firebase shows a block called `firebaseConfig`. Keep that page open.
5. On GitHub, open `config.js` on the branch your site is published from. **Settings → Pages** shows which branch that is.
6. Click the pencil icon and replace the seven placeholder values with yours:

```js
firebase: {
  apiKey: "AIza...",
  authDomain: "overdrive-2026.firebaseapp.com",
  databaseURL: "https://overdrive-2026-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "overdrive-2026",
  storageBucket: "overdrive-2026.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
},
```

7. Click **Commit changes**. The site updates in a minute or two.

If `databaseURL` is missing from what Firebase shows you, copy the address from the top of the **Realtime Database → Data** tab.

These seven values are safe to publish, because the rules from step 2 protect your data. **Never put a password in this repository.**

## 6. Open Stall Admin and load the menu

1. Open your site and tap the **OVERDRIVE** logo at the top left **8 times quickly**, or add `#admin` to the address.
2. Sign in with an email and password from step 3.
3. Click **Load starter games and menu**. The nine games and four snacks are now in your database.

If you see "One last step: approve this account", that person isn't approved yet. Copy the ID shown and add it as in step 4. The panel unlocks by itself.

**You're live.**

---

## What Stall Admin does

| Tab | What you can do |
| --- | --- |
| Snacks | Mark a snack in stock, almost gone or sold out. Change prices. Add or delete snacks. |
| Scores | Add high scores and prize winners. Edit or delete them. |
| Games | Set a price per play, hide a game, change how it's tracked, add your own. |
| Alerts | Send an announcement to every phone that has the site open. |

How each game is tracked at the start:

| Tracking | Games |
| --- | --- |
| High score board | Hoop Blitz, Cup Tower, Balloon Darts |
| Prize winners list | 10 Second Stop, Spin The Wheel, Riddle Jar |
| Just for fun | Foosball, Wire Buzz, Bottle Knocker |

## Check that it works

Open the site on a second phone, then:

1. Mark Maggi as sold out. The second phone changes without a reload.
2. Mark it back in stock.
3. Add a Hoop Blitz score. It appears in the big tile at the top.
4. Send an announcement, then clear it.
5. Delete the test score.

---

## Optional: Hoop Blitz scores from the ESP32

The board gets its own account, which can only add new Hoop Blitz scores. It can't edit, delete or touch anything else.

1. In **Authentication → Users**, add a user such as `esp32-hoop@your-stall.local` with its own strong password. Copy its **User UID**.
2. In **Realtime Database → Data**, add a key called `devices` at the top level. Inside it, add the UID as the key and `basketball` as the value:

```
devices
  z7QwExampleDeviceId: "basketball"
```

3. Download `esp32/hoop_blitz_esp32_38pin.ino` and open it in the Arduino IDE. Install the **ArduinoJson** library.
4. Fill in the lines at the top: Wi-Fi name and password, `FIREBASE_API_KEY` (your `apiKey`), `FIREBASE_DB_URL` (your `databaseURL`, with no `/` at the end), and the board's email and password.
5. Flash it to the **38-pin** ESP32 only. The 30-pin board keeps the LiDAR and display code.
6. Open the Serial Monitor at 115200 baud, type a number such as `55` and press Enter. It should appear on the site.

Keep your filled-in copy of the sketch on your computer. Don't upload it to GitHub, because it contains passwords.

`basketball` is the ID for Hoop Blitz inside the database. Don't change it.

## Optional: sign in with Google

1. In **Authentication → Sign-in method**, add **Google** and save.
2. In **Authentication → Settings → Authorized domains**, add `haymayia.github.io`.
3. In `config.js`, change `googleSignIn: false` to `true`.

Each Google account still needs approving as in step 4.

---

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The pill at the top says "Live soon" | `config.js` still has placeholder values, or the site hasn't updated yet. Wait two minutes and reload. |
| "We can't reach the live scores" | Check `databaseURL` in `config.js`, including the region part. |
| A permission error | Publish `database.rules.json` again (step 2). |
| "That email and password don't match" | Reset the password in **Authentication → Users**. |
| "One last step: approve this account" | Add that ID under `admins` with the value `true` (step 4). |
| The ESP32 says HTTP 401 | Check that its UID is under `devices` with the value `basketball`, and that you loaded the starter games (step 6). |
