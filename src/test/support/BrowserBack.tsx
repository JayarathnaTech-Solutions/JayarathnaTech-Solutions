import { useNavigate } from 'react-router'

/** Stands in for the browser's Back button. */
export const BrowserBack = () => {
    const navigate = useNavigate()

    return (
        <button type="button" onClick={() => navigate(-1)}>
            Browser back
        </button>
    )
}
