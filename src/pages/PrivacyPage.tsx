import { Link } from 'react-router'
import InfoLayout, { InfoSection } from '@/components/InfoLayout'
import { LEGAL_UPDATED, SITE_INFO } from '@/lib/site-info'

// Keep this true: when MuyChat starts to save or share something new, change
// the text here and the date in site-info.ts. Meta checks this page too.
export default function PrivacyPage() {
  return (
    <InfoLayout
      title="Privacy Policy"
      intro="What MuyChat saves, why we need it, and how to have it deleted."
      updated={LEGAL_UPDATED}
    >
      <InfoSection title="Who we are">
        <p>
          MuyChat is an inbox for online sellers. Shop staff use it to answer messages from their shop's Facebook Page
          and Telegram bot.{SITE_INFO.owner && ` MuyChat is run by ${SITE_INFO.owner}.`}
        </p>
        <p>
          Each shop decides how it uses its customers' messages. We store and show those messages for the shop. If you
          are a customer of a shop, you can ask the shop or us about your data.
        </p>
      </InfoSection>

      <InfoSection title="If you have an account">
        <p>We save:</p>
        <ul>
          <li>your name, email address and, if you give it, your phone number</li>
          <li>your password, in a protected form that we cannot read</li>
          <li>your shop, your role in it, your plan and the invites you send</li>
          <li>the replies and files you send, and that you sent them</li>
        </ul>
        <p>People in the same shop can see each other's email address and role.</p>
      </InfoSection>

      <InfoSection title="If you write to a shop">
        <p>When you write to a shop that uses MuyChat, we receive from Facebook or Telegram, and save:</p>
        <ul>
          <li>your name, your profile photo and your ID number on that app</li>
          <li>your messages, photos, videos, voice messages and files</li>
          <li>the time of each message and, on Facebook, when you have seen the shop's replies</li>
        </ul>
        <p>Only the people in that shop can see your chat in MuyChat. Other shops cannot.</p>
      </InfoSection>

      <InfoSection title="If you connect a channel">
        <p>
          When you connect a Facebook Page, Facebook asks you to allow MuyChat to see your list of Pages, read and send
          the Page's messages, and receive new ones. We save the Page's name, its ID and an access key. For Telegram we
          save your bot's name and token.
        </p>
        <p>
          These keys are used only to run your inbox. They are never shown in the app, and we delete them when you
          disconnect the channel.
        </p>
      </InfoSection>

      <InfoSection title="How we use it">
        <ul>
          <li>to show your chats and deliver your replies</li>
          <li>to log you in and keep shops separate from each other</li>
          <li>to send emails you need, such as login codes and invites</li>
          <li>to fix problems and stop misuse</li>
        </ul>
        <p>We do not sell your data, and we do not use your messages for advertising.</p>
      </InfoSection>

      <InfoSection title="Who else handles it">
        <p>We use other companies to run MuyChat. They get only what they need for their part:</p>
        <ul>
          <li>Supabase: accounts and the database</li>
          <li>Cloudflare: the website, our server and stored files</li>
          <li>an email service: login codes and invites</li>
          <li>Meta (Facebook) and Telegram: they deliver the messages and have their own privacy policies</li>
        </ul>
        <p>
          Their computers may be outside Cambodia. We may also share data if the law requires it.
        </p>
      </InfoSection>

      <InfoSection title="Saved in your browser">
        <p>
          MuyChat saves your login and a few choices, such as the shop you opened last, in your browser. If you turn off
          "Remember me", we also use one small cookie to log you out when the browser closes. We do not use advertising
          or tracking cookies.
        </p>
      </InfoSection>

      <InfoSection title="How long we keep it">
        <p>
          We keep chats and accounts while the shop uses MuyChat, or until someone asks us to delete them. Disconnecting
          a channel stops new messages, but the old chats stay in the shop's inbox.
        </p>
      </InfoSection>

      {/* Meta's app settings can link to /privacy#delete-data. */}
      <InfoSection id="delete-data" title="Delete your data">
        <p>
          You can ask us to show, correct or delete your data. This is for shop owners, staff and customers of a shop.{' '}
          <Link to="/contact">Contact us</Link> and tell us:
        </p>
        <ul>
          <li>the email of your MuyChat account, or</li>
          <li>the name of the shop you wrote to, and your name on Facebook or Telegram</li>
        </ul>
        <p>
          We may ask you to prove that the account is yours. We then delete your data within 30 days, unless the law
          says we must keep it. We cannot delete messages from Facebook or Telegram themselves.
        </p>
      </InfoSection>

      <InfoSection title="How we protect it">
        <p>
          Connections are encrypted, files are private, and the database checks that people only see their own shop's
          chats. No system is perfectly safe. If something goes wrong with your data, we will tell the people affected.
        </p>
      </InfoSection>

      <InfoSection title="Changes">
        <p>
          When this policy changes, we update this page and its date. If a change is important, we also tell account
          owners by email or in MuyChat.
        </p>
      </InfoSection>
    </InfoLayout>
  )
}
