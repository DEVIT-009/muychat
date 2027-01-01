import { Link } from 'react-router'
import InfoLayout, { InfoSection } from '@/components/InfoLayout'
import { LEGAL_UPDATED, SITE_INFO } from '@/lib/site-info'

// When real payments start: rewrite "Plans and payment".
export default function TermsPage() {
  return (
    <InfoLayout
      title="Terms of Use"
      intro="The rules for using MuyChat. By creating an account, you agree to them."
      updated={LEGAL_UPDATED}
    >
      <InfoSection title="What MuyChat does">
        <p>
          MuyChat shows messages from your shop's Facebook Page and Telegram bot in one inbox, and sends your replies.
          {SITE_INFO.owner && ` It is run by ${SITE_INFO.owner}.`}
        </p>
        <p>MuyChat is not part of Meta or Telegram.</p>
      </InfoSection>

      <InfoSection title="Your account">
        <ul>
          <li>Use your own email address and correct details.</li>
          <li>You must be 18 or older, or have permission from a parent or guardian.</li>
          <li>Keep your password private. Each staff member needs their own login.</li>
          <li>Tell us quickly if you think someone else used your account.</li>
        </ul>
      </InfoSection>

      <InfoSection title="Your shop and staff">
        <p>
          Each shop has one owner. The owner decides who joins and who is an admin, and is responsible for how the team
          uses MuyChat. Only connect Pages and bots that you are allowed to manage.
        </p>
      </InfoSection>

      <InfoSection title="Your customers' data">
        <p>
          Use your customers' messages and details only to serve them, and follow the law. If a customer asks you to
          delete their data, help them or send them to us. Our <Link to="/privacy">Privacy Policy</Link> explains what
          we save.
        </p>
      </InfoSection>

      <InfoSection title="What is not allowed">
        <ul>
          <li>spam, scams, threats or messages that break the law</li>
          <li>selling illegal products</li>
          <li>sending viruses, or trying to break into MuyChat or another shop</li>
          <li>breaking the rules of Facebook or Telegram</li>
        </ul>
      </InfoSection>

      <InfoSection title="Facebook and Telegram">
        <p>
          MuyChat depends on these services and must follow their rules. For example, Facebook lets a Page reply only
          within 24 hours of the customer's last message. If they change something or stop working, parts of MuyChat may
          stop too.
        </p>
      </InfoSection>

      <InfoSection title="Plans and payment">
        <p>
          MuyChat is a free test version now. Choosing Plus or Pro costs nothing, and the payment page is only a
          demonstration: no money is taken. Before we ask for money, we will show you the price, and you can decide
          whether to continue.
        </p>
      </InfoSection>

      <InfoSection title="Your content">
        <p>
          Your messages and files stay yours. You allow us to store, show and send them, only to run MuyChat for you.
        </p>
      </InfoSection>

      <InfoSection title="Stopping">
        <p>
          You can stop at any time. To delete your account or shop, <Link to="/contact">contact us</Link>. We may pause
          or close an account that breaks these terms. When we can, we tell you first.
        </p>
      </InfoSection>

      <InfoSection title="Our responsibility">
        <p>
          We work to keep MuyChat running, but we cannot promise that it always works or never loses a message. Keep your
          own copy of important information, such as orders and payments.
        </p>
        <p>
          As far as the law allows, we are not responsible for lost sales or other indirect losses from using MuyChat.
        </p>
      </InfoSection>

      <InfoSection title="Law and changes">
        <p>The law of the Kingdom of Cambodia applies to these terms.</p>
        <p>
          When the terms change, we update this page and its date. If a change is important, we tell account owners
          before it starts.
        </p>
      </InfoSection>
    </InfoLayout>
  )
}
