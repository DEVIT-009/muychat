import { Link } from 'react-router'
import InfoLayout, { InfoSection } from '@/components/InfoLayout'
import { SITE_INFO } from '@/lib/site-info'

export default function ContactPage() {
  const { owner, email, telegram } = SITE_INFO

  return (
    <InfoLayout title="Contact us" intro="Questions, problems or ideas about MuyChat? Write to us in Khmer or English.">
      {email && (
        <InfoSection title="Email">
          <p>
            <a href={`mailto:${email}`} className="break-all">
              {email}
            </a>
          </p>
        </InfoSection>
      )}
      {telegram && (
        <InfoSection title="Telegram">
          <p>
            <a href={`https://t.me/${telegram}`} target="_blank" rel="noopener noreferrer">
              @{telegram}
            </a>
          </p>
        </InfoSection>
      )}
      {!email && !telegram && (
        <InfoSection title="Email and Telegram">
          <p>Our contact details will be here soon.</p>
        </InfoSection>
      )}
      {owner && (
        <InfoSection title="Who runs MuyChat">
          <p>{owner}</p>
        </InfoSection>
      )}
      <InfoSection title="You need help">
        <p>
          Tell us your shop's name and what happened. A screenshot helps. Never send us your password or your bot token.
        </p>
      </InfoSection>
      <InfoSection title="You bought from a shop">
        <p>
          We don't sell products and can't see your order. Please write to the shop in Messenger or Telegram, where you
          talked to them before.
        </p>
      </InfoSection>
      <InfoSection title="You want your data deleted">
        <p>
          Read <Link to="/privacy#delete-data">how to delete your data</Link> and send us the details listed there.
        </p>
      </InfoSection>
    </InfoLayout>
  )
}
